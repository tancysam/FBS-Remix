import clsx from "clsx";
import { ArrowLeft, ArrowRight, ChevronLeft, ChevronRight, RefreshCw, Star, X } from "lucide-react";
import { createPortal } from "react-dom";
import { memo, useCallback, type KeyboardEvent, type PointerEvent, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import type { MyBooking, Option, RoomDay } from "../../lib/api";
import { byKeyboard } from "../../lib/input";
import { durationLabel, indexToTime } from "../../lib/time";
import { Button, IconButton } from "../../ui/kit";
import { gridView, panWithPointer, scrollGridTo } from "./scroll";
import { useTouchHold } from "../../lib/hold";
import { bookableRun, type Clock, KIND_LABEL, type Leg, type Need, rangeLabel, type Segment, segments, type Selection } from "./model";

export interface RowData {
  id: string;
  name: string;
  /** Undefined while this room's schedule is still loading. */
  day?: RoomDay;
  error?: string;
  /** Start slots where the wanted duration fits. */
  fits: number[];
  mine: { from: number; to: number; booking: MyBooking }[];
}

export interface GridProps {
  date: string;
  clock: Clock & { minutes: number };
  /** `onClear` puts a remove button on the section's heading (the room opened from the map or a link). */
  sections: { title: string; rows: RowData[]; onClear?: () => void; clearLabel?: string }[];
  need: Need;
  /** Half hours a click selects. */
  pickSlots: number;
  /** The open hours of the day; all of them are on the board and it scrolls sideways through them. */
  range: { first: number; last: number };
  /** True when twelve hours fill the width at a time; false when the whole day is squeezed in. */
  windowed: boolean;
  /** Receives the scrolling element, so the hours shown can be read and moved from outside. */
  scrollRef?: (node: HTMLDivElement | null) => void;
  /** Bookable rooms per half hour, indexed by slot. */
  selection: Selection | null;
  /** A suggested chain of rooms, drawn like a selection but not adjustable. */
  plan: Leg[] | null;
  onSelect: (selection: Selection | null) => void;
  /** Told when a mouse drag over the slots starts and ends, so the booking panel can wait for the release. */
  onDragging?: (dragging: boolean) => void;
  isFavourite: (id: string) => boolean;
  onToggleFavourite: (room: Option) => void;
  onOpenRoom: (room: Option) => void;
  onRetry: (roomId: string) => void;
  focusId?: string;
  /** Phone layout: a narrow room column, wider slots to tap, and no free-room bars in the header. */
  compact?: boolean;
  /**
   * Pixels of the board's right side under a drawer. The board scrolls that much further, so its last hours can be
   * brought out from under it, and its "later" button stops beside the drawer. The slots keep their width.
   */
  endInset?: number;
}

/** Where the board opens when nothing else says where to look: 08:00, when most people start booking. */
export const DAY_START = 16;

/** Below this board width, in pixels, the room column is the narrow one: names split over two lines, no pill. */
const NARROW_BOARD = 640;

/** Half hours that fill the width of the board when it is not on "Whole day". */
const SHOWN_SLOTS = 24;

export function slotWidth(available: number, cols: number, windowed: boolean, compact: boolean) {
  const shown = windowed ? Math.min(cols, SHOWN_SLOTS) : cols;
  const fitted = Math.max(1, available / shown);
  return Math.floor(windowed ? Math.max(compact ? 30 : 24, fitted) : fitted);
}

const left = (index: number, first: number) => `calc(${index - first} * var(--cw))`;
const width = (slots: number) => `calc(${slots} * var(--cw))`;

/**
 * Eases the selection bar from its last span to the new one, so a drag or the click that fills in the wanted length
 * grows the bar instead of snapping it. A new change mid-way starts from where the bar is, so a fast drag stays
 * smooth. A jump to a separate stretch, a key press and reduced motion change it at once. The ends are animated in
 * slots (`var(--cw)`), so the columns resizing as the booking panel opens never leaves the bar behind.
 */
function useStretch(from: number | null, to: number | null, first: number) {
  const bar = useRef<HTMLDivElement>(null);
  const last = useRef<{ from: number; to: number } | null>(null);
  useLayoutEffect(() => {
    const prev = last.current;
    last.current = from === null || to === null ? null : { from, to };
    const el = bar.current;
    if (!el || !prev || from === null || to === null || (prev.from === from && prev.to === to)) return;
    const running = el.getAnimations();
    const still = prev.to <= from || to <= prev.from || byKeyboard() || matchMedia("(prefers-reduced-motion: reduce)").matches;
    // Read where an unfinished stretch has got to before stopping it.
    const now = running.length ? getComputedStyle(el) : null;
    const start = now ? { left: now.left, width: now.width } : { left: left(prev.from, first), width: width(prev.to - prev.from) };
    running.forEach((a) => a.cancel());
    if (still) return;
    const ease = getComputedStyle(document.documentElement).getPropertyValue("--ease-out").trim() || "ease-out";
    el.animate([start, { left: el.style.left, width: el.style.width }], { duration: 140, easing: ease });
  }, [from, to, first]);
  return bar;
}

/** Hours between time labels, so that labels never run into each other however narrow the columns get. */
function labelStep(cw: number): number {
  return [1, 2, 3, 4, 6, 12].find((hours) => hours * 2 * cw >= 44) ?? 24;
}

/** The text that fits a selection this many pixels wide: both times, the start alone, or nothing. */
function fittedRange(from: number, to: number, px: number): string | null {
  if (px >= 88) return rangeLabel(from, to);
  if (px >= 44) return indexToTime(from);
  return null;
}

function tipFor(seg: Segment): { title: string; body: string } {
  const title = `${rangeLabel(seg.from, seg.to)} · ${KIND_LABEL[seg.kind]}`;
  const own = seg.info.filter((line) => !/^Booking Time:/i.test(line));
  return { title, body: own.join("\n") };
}


export function ScheduleCells({ segs, rowIndex, name, first, need, selection, freeDisabled = false }: {
  freeDisabled?: boolean; segs: Segment[]; rowIndex: number; name: string; first: number; need?: Need; selection: { from: number; to: number } | null;
}) {
  return segs.map((seg) => {
    if (seg.kind === "closed") return null;
    const style = { left: left(seg.from, first), width: width(seg.to - seg.from) };
    const tip = tipFor(seg);
    if (seg.kind === "free") {
      const outside = need && (seg.from < need.from || seg.from >= need.to);
      // Free cells that touch share one line, inside an hour and across it; only the ends of a run are rounded.
      const joinsPrev = segs.some((o) => o.kind === "free" && o.to === seg.from);
      const joinsNext = segs.some((o) => o.kind === "free" && o.from === seg.to);
      return (
        <button
          key={seg.from}
          type="button"
          role="gridcell"
          data-nav
          data-row={rowIndex}
          data-col={seg.from}
          aria-selected={!!selection && seg.from >= selection.from && seg.from < selection.to}
          data-free={freeDisabled ? undefined : true}
          aria-disabled={freeDisabled || undefined}
          tabIndex={-1}
          data-tip-title={tip.title}
          aria-label={`${name}, ${rangeLabel(seg.from, seg.to)}, free${freeDisabled ? ", daily limit reached" : ""}`}
          style={style}
          className={clsx(
            "absolute inset-y-1 cursor-pointer touch-manipulation border hover:brightness-95 active:brightness-90 dark:hover:brightness-125",
            joinsPrev ? "border-l-0" : "rounded-l-[5px]",
            !joinsNext && "rounded-r-[5px]",
            freeDisabled ? "cursor-default border-line bg-surface-2" : outside ? "border-line-strong bg-surface-2" : "border-free-line bg-free",
          )}
        />
      );
    }
    return (
      <div
        key={seg.from}
        role="gridcell"
        data-nav
        data-row={rowIndex}
        data-col={seg.from}
        tabIndex={-1}
        data-tip-title={tip.title}
        data-tip={tip.body}
        aria-label={`${name}, ${rangeLabel(seg.from, seg.to)}, ${KIND_LABEL[seg.kind]}${tip.body ? `. ${tip.body.replaceAll("\n", ". ")}` : ""}`}
        style={style}
        className={clsx(
          "absolute inset-y-1 flex items-center overflow-hidden rounded-[5px] px-1.5 text-[11px] font-medium whitespace-nowrap",
          seg.kind === "booked" && "bg-busy text-busy-ink",
          seg.kind === "pending" && "cell-pending bg-pending text-pending-ink",
          seg.kind === "unavailable" && "cell-unavailable bg-unavailable text-ink-3",
          seg.kind === "mine" && "bg-brand text-brand-ink",
          seg.kind === "past" && "bg-transparent",
        )}
      >
        {seg.to - seg.from >= 3 && seg.kind === "mine" && <span className="truncate">You</span>}
      </div>
    );
  });
}

export function SelectionBar({ selection, first, last, cw }: {
  selection: { from: number; to: number } | null; first: number; last: number; cw: number;
}) {
  const selFrom = selection ? Math.max(selection.from, first) : 0;
  const selTo = selection ? Math.min(selection.to, last) : 0;
  const selText = selection && fittedRange(selection.from, selection.to, (selTo - selFrom) * cw);
  const selBar = useStretch(selection ? selFrom : null, selection ? selTo : null, first);
  if (!selection || selTo <= selFrom) return null;
  return (
    <div
      ref={selBar}
      className="pointer-events-none absolute inset-y-0.5 z-[6] flex items-center justify-center rounded-md border-2 border-brand bg-brand/90 text-[11px] font-semibold whitespace-nowrap text-brand-ink shadow-sm"
      style={{ left: left(selFrom, first), width: width(selTo - selFrom) }}
    >
      {selText && <span className="truncate px-1">{selText}</span>}
      <span data-handle="start" className="sel-handle pointer-events-auto absolute inset-y-0 -left-1 w-2.5 cursor-ew-resize" aria-hidden />
      <span data-handle="end" className="sel-handle pointer-events-auto absolute inset-y-0 -right-1 w-2.5 cursor-ew-resize" aria-hidden />
    </div>
  );
}

export function TimeRuler({ first, last, cw, node, need }: {
  first: number; last: number; cw: number; node: HTMLElement | null; need?: Need;
}) {
  const cols = last - first;
  const step = labelStep(cw);
  return (
    <div
      className="relative shrink-0 cursor-grab data-panning:cursor-grabbing"
      style={{ width: width(last - first), height: 32 }}
      onPointerDown={(e) => panWithPointer(e, node)}
    >
      {Array.from({ length: cols }, (_, k) => first + k).map((i) => (
        <div key={i} className="absolute inset-y-0" style={{ left: left(i, first), width: width(1) }}>
          {i % 2 === 0 && (i / 2) % step === 0 && (
            <span role="columnheader" className={clsx("absolute top-2 left-1 text-[11px] font-medium", need && (i < need.from || i >= need.to) ? "text-ink-3" : "text-ink-2")}>
              {indexToTime(i)}
            </span>
          )}
          {i % 2 === 0 && <div className="absolute inset-y-0 -left-px w-px bg-line" />}
        </div>
      ))}
    </div>
  );
}

export function TimeMarker({ date, today, at, first, last, board = false }: {
  date: string; today: string; at: number; first: number; last: number; board?: boolean;
}) {
  const end = date < today ? last : Math.min(at, last);
  if (date > today || end <= first) return null;
  const origin = board ? "var(--nw)" : "0px";
  const top = board ? 32 : 0;
  return (
    <>
      <div aria-hidden className="pointer-events-none absolute bottom-0 z-[4] bg-past backdrop-blur-[1.5px]"
        style={{ top, left: origin, width: width(end - first) }} />
      {date === today && at < last && (
        <div aria-hidden className="pointer-events-none absolute bottom-0 z-[5] w-0.5 bg-danger"
          style={{ top, left: `calc(${origin} + ${at - first} * var(--cw))` }}>
          <span className="absolute -top-1 -left-1 size-2.5 rounded-full bg-danger" />
        </div>
      )}
    </>
  );
}

const Row = memo(function Row({
  row,
  rowIndex,
  date,
  today,
  nowIndex,
  first,
  last,
  need,
  selection,
  marks,
  favourite,
  focused,
  compact,
  narrow,
  cw,
  onToggleFavourite,
  onOpenRoom,
  onRetry,
}: {
  compact?: boolean;
  /** The room column is the narrow one, decided by the board's own width rather than the window's. */
  narrow: boolean;
  /** Width of a half hour in pixels. */
  cw: number;
  row: RowData;
  rowIndex: number;
  date: string;
  today: string;
  nowIndex: number;
  first: number;
  last: number;
  need: Need;
  selection: Selection | null;
  marks?: Leg[];
  favourite: boolean;
  focused: boolean;
  onToggleFavourite: (room: Option) => void;
  onOpenRoom: (room: Option) => void;
  onRetry: (roomId: string) => void;
}) {
  const segs = useMemo(
    () => (row.day ? segments(row.day, date, { today, nowIndex }, first, last, row.mine) : []),
    [row.day, row.mine, date, today, nowIndex, first, last],
  );
  const firstFit = row.fits[0];
  const room = { id: row.id, name: row.name };
  // In the narrow column the building ("LKCSB") goes under the room ("GSR 2-1"), so neither is cut short.
  const cut = narrow ? row.name.indexOf(" ") : -1;

  return (
    <div role="row" data-room={row.id} className={clsx("flex border-b border-line", compact ? "min-h-12" : "min-h-10", focused && "bg-brand-soft")}>
      <div
        role="rowheader"
        data-tour={rowIndex === 0 ? "room" : undefined}
        className={clsx("sticky left-0 z-10 flex shrink-0 items-center gap-0.5 border-r border-line pr-2 pl-1", focused ? "bg-brand-soft" : "bg-surface")}
        style={{ width: "var(--nw)" }}
      >
        <button
          type="button"
          data-nav
          data-row={rowIndex}
          data-col={-2}
          data-tour={rowIndex === 0 ? "star" : undefined}
          tabIndex={-1}
          aria-pressed={favourite}
          aria-label={favourite ? `Remove ${row.name} from favourites` : `Add ${row.name} to favourites`}
          title={favourite ? "Remove from favourites" : "Add to favourites"}
          onClick={() => onToggleFavourite(room)}
          className={clsx("flex size-7 shrink-0 items-center justify-center rounded-md hover:bg-surface-2", favourite ? "text-gold" : "text-ink-3 hover:text-ink-2")}
        >
          <Star className="size-4" fill={favourite ? "currentColor" : "none"} />
        </button>
        <button
          type="button"
          data-nav
          data-row={rowIndex}
          data-col={-1}
          tabIndex={-1}
          onClick={() => onOpenRoom(room)}
          title={`${row.name}: details and week view`}
          className="min-w-0 flex-1 rounded-md px-1 py-1 text-left text-xs leading-tight font-medium wrap-anywhere hover:bg-surface-2 hover:underline sm:text-[13px]"
        >
          {cut > 0 ? (
            <>
              <span className="block">{row.name.slice(cut + 1)}</span>
              <span className="block text-[11px] font-normal text-ink-3">{row.name.slice(0, cut)}</span>
            </>
          ) : (
            row.name
          )}
        </button>
        {row.day && (
          <span
            className={clsx(
              // The narrow column has room for the star and the name only.
              "shrink-0 rounded-full px-1.5 py-0.5 text-[11px] font-semibold",
              narrow && "hidden",
              firstFit !== undefined ? "border border-line-strong bg-free text-free-ink" : "bg-surface-2 text-ink-3",
            )}
            title={firstFit !== undefined ? `Earliest ${durationLabel(need.slots)} slot starts at ${indexToTime(firstFit)}` : `No ${durationLabel(need.slots)} slot in this time range`}
          >
            {firstFit !== undefined ? indexToTime(firstFit) : "No fit"}
          </span>
        )}
      </div>
      <div
        data-track
        className="relative shrink-0 bg-surface-2/60"
        style={{
          width: width(last - first),
          // The hour line is the last pixel before the hour, where the border between two joined cells sits too.
          backgroundImage: "linear-gradient(to left, var(--line) 1px, transparent 1px)",
          backgroundSize: "calc(var(--cw) * 2) 100%",
        }}
      >
        {!row.day && !row.error && <div className="skeleton absolute inset-x-1 inset-y-2" aria-label="Loading availability" />}
        {row.error && (
          <div className="absolute inset-0 flex items-center gap-2 px-3 text-[13px] text-danger">
            <span className="truncate">Could not load this room. {row.error}</span>
            <Button variant="ghost" size="sm" className="text-danger" icon={<RefreshCw className="size-3.5" />} onClick={() => onRetry(row.id)}>
              Retry
            </Button>
          </div>
        )}
        <ScheduleCells segs={segs} first={first} rowIndex={rowIndex} name={row.name} need={need} selection={selection} />
        {marks?.map((leg) => {
          const from = Math.max(leg.from, first);
          const to = Math.min(leg.to, last);
          const text = fittedRange(leg.from, leg.to, (to - from) * cw);
          return to <= from ? null : (
            <div
              key={leg.from}
              data-plan-leg
              className="pointer-events-none absolute inset-y-0.5 z-[6] flex items-center justify-center rounded-md border-2 border-brand bg-brand/90 text-[11px] font-semibold whitespace-nowrap text-brand-ink shadow-sm"
              style={{ left: left(from, first), width: width(to - from) }}
            >
              {text && <span className="truncate px-1">{text}</span>}
            </div>
          );
        })}
        <SelectionBar selection={selection} first={first} last={last} cw={cw} />
      </div>
    </div>
  );
});

/** The floating note that explains whichever slot the pointer or keyboard focus is on. */
export function Tip({ host }: { host: React.RefObject<HTMLDivElement | null> }) {
  const [tip, setTip] = useState<{ title: string; body: string; x: number; y: number } | null>(null);
  useEffect(() => {
    const node = host.current;
    if (!node) return;
    const show = (e: Event) => {
      const el = (e.target as HTMLElement).closest<HTMLElement>("[data-tip-title]");
      if (!el) return setTip(null);
      const rect = el.getBoundingClientRect();
      setTip({ title: el.dataset["tipTitle"] ?? "", body: el.dataset["tip"] ?? "", x: rect.left + rect.width / 2, y: rect.top });
    };
    const hide = () => setTip(null);
    node.addEventListener("pointerover", show);
    node.addEventListener("focusin", show);
    node.addEventListener("pointerleave", hide);
    node.addEventListener("focusout", hide);
    node.addEventListener("scroll", hide, true);
    return () => {
      node.removeEventListener("pointerover", show);
      node.removeEventListener("focusin", show);
      node.removeEventListener("pointerleave", hide);
      node.removeEventListener("focusout", hide);
      node.removeEventListener("scroll", hide, true);
    };
  }, [host]);
  if (!tip) return null;
  const x = Math.min(Math.max(tip.x, 160), window.innerWidth - 160);
  // Rendered on the body: inside a dialog, a transformed ancestor would make `fixed` relative to it instead of the window.
  return createPortal(
    <div
      role="tooltip"
      className="pointer-events-none fixed z-[60] w-max max-w-80 -translate-x-1/2 -translate-y-full rounded-inner bg-ink px-2.5 py-1.5 text-xs text-bg shadow-pop"
      style={{ left: x, top: tip.y - 6 }}
    >
      <p className="font-semibold wrap-anywhere">{tip.title}</p>
      {tip.body && <p className="mt-0.5 whitespace-pre-line wrap-anywhere opacity-80">{tip.body}</p>}
    </div>,
    document.body,
  );
}

/**
 * The board's time row steers it: arrows at both ends move two hours, and on today, while the time now is scrolled
 * off screen, a "Now" button in the corner brings it back, with an arrow pointing towards it. Each part reads the scroll
 * position itself and updates only when an edge or the side of now changes, so scrolling never re-renders the board.
 */
export function TimeNav({ part, node, first, last, cw, now, inset = 0 }: {
  part: "start" | "end"; node: HTMLElement | null; first: number; last: number; cw: number; now?: number;
  /** Pixels on the right under a drawer (Grid's `endInset`): the hours there do not count as on screen. */
  inset?: number;
}) {
  const [edges, setEdges] = useState({ start: true, end: true, side: 0 });
  const nowButton = useRef<HTMLButtonElement>(null);
  const earlier = useRef<HTMLButtonElement>(null);
  const shown = now !== undefined && now > first && now < last ? now : undefined;
  useEffect(() => {
    if (!node) return;
    let frame = 0;
    const read = () => {
      frame = 0;
      const view = gridView(node, first);
      const start = node.scrollLeft <= 1;
      const end = node.scrollLeft + node.clientWidth >= node.scrollWidth - 1;
      const size = Math.max(1, view.size - inset / view.cw);
      const side = shown === undefined ? 0 : shown < view.first + 0.25 ? -1 : shown > view.first + size - 0.25 ? 1 : 0;
      // The Now button goes once now is in view; keep keyboard focus in the row instead of dropping it to the page.
      if (side === 0 && nowButton.current && nowButton.current === document.activeElement && !start) earlier.current?.focus({ preventScroll: true });
      setEdges((e) => (e.start === start && e.end === end && e.side === side ? e : { start, end, side }));
    };
    const queue = () => (frame ||= requestAnimationFrame(read));
    read();
    node.addEventListener("scroll", queue, { passive: true });
    const observer = new ResizeObserver(queue);
    observer.observe(node);
    return () => {
      cancelAnimationFrame(frame);
      node.removeEventListener("scroll", queue);
      observer.disconnect();
    };
  }, [node, first, shown, cw, inset]);

  const shift = (slots: number) => node && scrollGridTo(node, first, Math.round(gridView(node, first).first) + slots);

  if (part === "end") {
    return (
      <div
        className={clsx("pointer-events-none sticky right-0 z-10 -ml-12 flex w-12 shrink-0 items-center justify-end bg-linear-to-l from-surface from-55% to-transparent pr-0.5", edges.end && "invisible")}
      >
        <IconButton label="Show later hours (])" className="pointer-events-auto" disabled={edges.end} onClick={() => shift(4)}>
          <ChevronRight className="size-4" />
        </IconButton>
      </div>
    );
  }
  return (
    <div className="flex h-full items-center gap-1 pr-0.5 pl-2">
      {shown !== undefined && edges.side !== 0 && (
        <button
          ref={nowButton}
          type="button"
          onClick={() => node && scrollGridTo(node, first, shown - 2)}
          aria-label="Show the time now"
          title="Show the time now"
          className="flex h-6 items-center gap-0.5 rounded-full bg-danger-soft px-2 text-[11px] font-semibold text-danger hover:brightness-95 active:brightness-90 dark:hover:brightness-125"
        >
          {edges.side < 0 && <ArrowLeft className="size-3" aria-hidden />}
          Now
          {edges.side > 0 && <ArrowRight className="size-3" aria-hidden />}
        </button>
      )}
      <IconButton ref={earlier} label="Show earlier hours ([)" className={clsx("ml-auto", edges.start && "invisible")} disabled={edges.start} onClick={() => shift(-4)}>
        <ChevronLeft className="size-4" />
      </IconButton>
    </div>
  );
}

export function Grid(props: GridProps) {
  const { date, clock, sections, need, pickSlots, range, windowed, selection, plan, onSelect, scrollRef, focusId, compact } = props;
  const { first, last } = range;
  const cols = last - first;
  const host = useRef<HTMLDivElement>(null);
  const [hostNode, setHostNode] = useState<HTMLDivElement | null>(null);
  const setHost = useCallback(
    (node: HTMLDivElement | null) => {
      host.current = node;
      setHostNode(node);
      scrollRef?.(node);
    },
    [scrollRef],
  );
  const drag = useRef<{ row: RowData; anchor: number; run: { from: number; to: number }; track: HTMLElement; moved: boolean; from: number; to: number } | null>(null);
  const skipClick = useRef(false);

  const rows = useMemo(() => sections.flatMap((s) => s.rows), [sections]);
  const rowById = useMemo(() => new Map(rows.map((r) => [r.id, r])), [rows]);
  const rowIndexById = useMemo(() => new Map(rows.map((r, i) => [r.id, i])), [rows]);

  const marksByRoom = useMemo(() => {
    const map = new Map<string, Leg[]>();
    for (const leg of plan ?? []) map.set(leg.roomId, [...(map.get(leg.roomId) ?? []), leg]);
    return map;
  }, [plan]);
  /** Width of a half hour in pixels, kept in step with the `--cw` that the layout effect below sets. */
  const [cw, setCw] = useState(0);
  /**
   * Whether the room column is the narrow one. It follows the board's width, not the window's, so a board squeezed
   * by the booking panel on a wide window still splits names and drops the earliest-time pill instead of cutting
   * the names short.
   */
  const [narrow, setNarrow] = useState(!!compact);

  // Size the slot columns so the hours shown fill the width where they can.
  useLayoutEffect(() => {
    const node = host.current;
    if (!node) return;
    const fit = () => {
      const narrow = !!compact || node.clientWidth < NARROW_BOARD;
      const nw = compact ? 104 : narrow ? 132 : 236;
      setNarrow(narrow);
      const cw = slotWidth(node.clientWidth - nw, cols, windowed, !!compact);
      // Keep the same hour at the left edge when the width changes, such as when the booking panel opens.
      const before = parseFloat(node.style.getPropertyValue("--cw")) || 0;
      const at = before ? node.scrollLeft / before : 0;
      node.style.setProperty("--nw", `${nw}px`);
      node.style.setProperty("--cw", `${cw}px`);
      setCw(cw);
      if (before && before !== cw) node.scrollLeft = at * cw;
    };
    fit();
    const observer = new ResizeObserver(fit);
    observer.observe(node);
    return () => observer.disconnect();
  }, [cols, windowed, compact]);

  // The grid is one Tab stop; arrow keys move inside it. The stop is a free slot as soon as one has loaded.
  useEffect(() => {
    const node = host.current;
    if (!node) return;
    const current = node.querySelector<HTMLElement>('[data-nav][tabindex="0"]');
    if (current?.hasAttribute("data-free") || (current && node.contains(document.activeElement))) return;
    const next = node.querySelector<HTMLElement>("[data-free]") ?? current ?? node.querySelector<HTMLElement>("[data-nav]");
    if (next && next !== current) {
      current?.setAttribute("tabindex", "-1");
      next.setAttribute("tabindex", "0");
    }
  });

  // Start with the useful part of the day in view: the wanted time range, or now, and otherwise 08:00.
  const morning = Math.max(first, DAY_START);
  const startAt = need.from > first ? need.from : date === clock.today ? Math.max(clock.nowIndex, morning) : morning;
  useEffect(() => {
    const node = host.current;
    if (!node) return;
    const cw = parseFloat(node.style.getPropertyValue("--cw")) || 0;
    node.scrollLeft = Math.max(0, ((windowed ? startAt - (startAt % 2) : startAt - 1) - first) * cw);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [date, need.from, first, windowed]);

  useEffect(() => {
    if (!focusId) return;
    host.current?.querySelector(`[data-room="${CSS.escape(focusId)}"]`)?.scrollIntoView({ block: "center" });
  }, [focusId, rows.length]);

  const indexAt = (track: HTMLElement, clientX: number) => {
    const rect = track.getBoundingClientRect();
    return first + Math.floor(((clientX - rect.left) / rect.width) * cols);
  };

  const pick = (row: RowData, from: number, to: number) => onSelect({ roomId: row.id, roomName: row.name, from, to });

  /** A click or Enter on a free slot selects the wanted duration from there, or as much of it as is free. */
  const selectFrom = (row: RowData, index: number) => {
    const run = row.day && bookableRun(row.day.cells, index, date, clock);
    if (run) pick(row, index, Math.min(index + pickSlots, run.to));
  };

  /**
   * A tap beside the chosen time, on the same free stretch, stretches the choice to it, as in the week view, so a
   * phone can choose a length with two taps. Anywhere else, a tap starts again there.
   */
  const tapAt = (row: RowData, index: number) => {
    const run = row.day && bookableRun(row.day.cells, index, date, clock);
    const s = selection;
    if (run && s?.roomId === row.id && s.from >= run.from && s.to <= run.to && (index < s.from || index >= s.to)) {
      pick(row, Math.min(index, s.from), Math.max(index + 1, s.to));
    } else selectFrom(row, index);
  };

  /** Moves the dragged end to the slot under the pointer, inside the free stretch the drag started on. */
  const dragTo = (clientX: number) => {
    const d = drag.current;
    if (!d) return;
    const at = Math.max(d.run.from, first, Math.min(d.run.to - 1, last - 1, indexAt(d.track, clientX)));
    if (at !== d.anchor) d.moved = true;
    const from = Math.min(d.anchor, at);
    const to = Math.max(d.anchor, at) + 1;
    if (from === d.from && to === d.to) return;
    d.from = from;
    d.to = to;
    pick(d.row, from, to);
  };

  /** Ends a drag. `still` runs when the pointer never moved, which makes the press a click or a tap. */
  const endDrag = (still?: (d: NonNullable<typeof drag.current>) => void) => {
    const d = drag.current;
    drag.current = null;
    props.onDragging?.(false);
    if (!d) return;
    if (!d.moved) still?.(d);
    skipClick.current = true;
    setTimeout(() => (skipClick.current = false), 0);
    d.track.closest("[data-room]")?.querySelector<HTMLElement>(`[data-col="${d.anchor}"]`)?.focus({ preventScroll: true });
  };

  const holdTouch = useTouchHold(hostNode);

  /**
   * A mouse drags the time at once. A finger or pen scrolls the board instead, so for them a drag on a free slot
   * starts only after a hold (lib/hold.ts), and a tap is left to `onClick`. The ends of the chosen time are the
   * exception: they can be taken straight away by any pointer, and on a touch screen they are drawn as knobs.
   */
  const onPointerDown = (e: PointerEvent<HTMLDivElement>) => {
    // A slot focused by a click must not draw the keyboard focus ring around the selection.
    e.currentTarget.dataset["pointer"] = "";
    if (e.button !== 0) return;
    const touch = e.pointerType !== "mouse";
    const target = e.target as HTMLElement;
    const rowEl = target.closest<HTMLElement>("[data-room]");
    const row = rowEl && rowById.get(rowEl.dataset["room"]!);
    const track = rowEl?.querySelector<HTMLElement>("[data-track]");
    if (!row?.day || !track) return;
    const handle = selection?.roomId === row.id ? target.closest<HTMLElement>("[data-handle]")?.dataset["handle"] : undefined;
    const cell = target.closest<HTMLElement>("[data-free]");
    let anchor: number;
    if (handle && selection) {
      // Dragging an edge keeps the opposite edge fixed.
      anchor = handle === "start" ? selection.to - 1 : selection.from;
    } else if (cell) {
      anchor = indexAt(track, e.clientX);
    } else {
      return;
    }
    const run = bookableRun(row.day.cells, anchor, date, clock);
    if (!run) return;

    if (touch && !handle) {
      holdTouch(e.nativeEvent, cell!, {
        start: () => {
          drag.current = { row, anchor, run, track, moved: false, from: anchor, to: anchor + 1 };
          props.onDragging?.(true);
          pick(row, anchor, anchor + 1);
        },
        move: dragTo,
        end: () => endDrag(),
      });
      return;
    }

    e.preventDefault();
    // A mouse on an edge is dragging from the first pixel; a finger on a knob may still be tapping the slot under it.
    drag.current = { row, anchor, run, track, moved: Boolean(handle) && !touch, from: handle && selection ? selection.from : anchor, to: handle && selection ? selection.to : anchor + 1 };
    props.onDragging?.(true);
    if (!handle) pick(row, anchor, anchor + 1);

    // Opening the booking panel resizes the columns under a still pointer, so only real movement counts as a drag.
    const { clientX: downX, clientY: downY } = e;
    let lastX = downX;
    const move = (ev: globalThis.PointerEvent) => {
      const d = drag.current;
      if (!d) return;
      if (ev.buttons === 0) return up();
      lastX = ev.clientX;
      if (!d.moved && Math.abs(ev.clientX - downX) < 5 && Math.abs(ev.clientY - downY) < 5) return;
      dragTo(ev.clientX);
    };
    const up = () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", up);
      endDrag((d) => {
        if (!handle) return selectFrom(d.row, d.anchor);
        // A tap on a knob is a tap on the slot beneath it, unless that slot is already chosen.
        const at = indexAt(d.track, lastX);
        if (at < d.from || at >= d.to) tapAt(d.row, at);
      });
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", up);
  };

  // Touch taps and the keyboard arrive here; mouse clicks were already handled as a drag.
  const onClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if (skipClick.current) return;
    const cell = (e.target as HTMLElement).closest<HTMLElement>("[data-free]");
    const row = cell && rowById.get(cell.closest<HTMLElement>("[data-room]")?.dataset["room"] ?? "");
    if (!cell || !row) return;
    const index = Number(cell.dataset["col"]);
    // Enter or Space chooses from that half hour; Shift and the arrows make it longer.
    if (e.detail === 0) selectFrom(row, index);
    else tapAt(row, index);
  };

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    // A modifier on its own, such as the start of a screenshot shortcut, is not keyboard use of the board.
    if (!["Shift", "Meta", "Control", "Alt"].includes(e.key)) delete e.currentTarget.dataset["pointer"];
    const el = (e.target as HTMLElement).closest<HTMLElement>("[data-nav]");
    const node = host.current;
    if (!el || !node || !e.key.startsWith("Arrow")) {
      if (el && (e.key === "Home" || e.key === "End")) {
        e.preventDefault();
        const inRow = [...node!.querySelectorAll<HTMLElement>(`[data-nav][data-row="${el.dataset["row"]}"]`)];
        (e.key === "Home" ? inRow[0] : inRow.at(-1))?.focus();
      }
      return;
    }
    e.preventDefault();
    const r = Number(el.dataset["row"]);
    const c = Number(el.dataset["col"]);
    const horizontal = e.key === "ArrowLeft" || e.key === "ArrowRight";
    const step = e.key === "ArrowRight" || e.key === "ArrowDown" ? 1 : -1;

    if (e.shiftKey && horizontal && selection && rowIndexById.get(selection.roomId) === r) {
      // Shift+arrows resize the selection from its end, inside the free stretch it sits in.
      const row = rowById.get(selection.roomId);
      const run = row?.day && bookableRun(row.day.cells, selection.from, date, clock);
      const to = selection.to + step;
      if (row && run && to > selection.from && to <= run.to) pick(row, selection.from, to);
      return;
    }

    let next: HTMLElement | undefined;
    if (horizontal) {
      const inRow = [...node.querySelectorAll<HTMLElement>(`[data-nav][data-row="${r}"]`)].sort((a, b) => Number(a.dataset["col"]) - Number(b.dataset["col"]));
      next = inRow[inRow.indexOf(el) + step];
    } else {
      // Up and down land on the slot closest in time, skipping rows with nothing to focus.
      for (let row = r + step; row >= 0 && row < rows.length && !next; row += step) {
        const options = [...node.querySelectorAll<HTMLElement>(`[data-nav][data-row="${row}"]`)];
        next = options.sort((a, b) => Math.abs(Number(a.dataset["col"]) - c) - Math.abs(Number(b.dataset["col"]) - c))[0];
      }
    }
    next?.focus();
  };

  const onFocus = (e: React.FocusEvent<HTMLDivElement>) => {
    const el = (e.target as HTMLElement).closest<HTMLElement>("[data-nav]");
    if (!el) return;
    host.current?.querySelectorAll('[data-nav][tabindex="0"]').forEach((other) => other !== el && other.setAttribute("tabindex", "-1"));
    el.setAttribute("tabindex", "0");
  };

  // Focus that leaves for another control and later comes back by Tab shows the ring again.
  const onBlur = (e: React.FocusEvent<HTMLDivElement>) => {
    if (e.relatedTarget && !e.currentTarget.contains(e.relatedTarget)) delete e.currentTarget.dataset["pointer"];
  };

  let rowIndex = 0;

  return (
    <div
      ref={setHost}
      role="grid"
      data-board
      aria-label={`Availability on ${date}. Arrow keys move between slots, Enter selects, Shift and arrows change the length.`}
      aria-rowcount={rows.length}
      className="scroll-thin relative min-h-36 flex-1 overflow-auto overscroll-x-contain bg-surface scroll-pl-[var(--nw)] select-none"
      // Padding, not a spacer: `clientWidth` includes it, so the slots are not resized, and sticky parts keep clear.
      style={props.endInset ? { paddingRight: props.endInset, scrollPaddingRight: props.endInset } : undefined}
      onPointerDown={onPointerDown}
      onClick={onClick}
      onKeyDown={onKeyDown}
      onFocus={onFocus}
      onBlur={onBlur}
    >
      <div className="relative w-max min-w-full">
        <div role="row" className="sticky top-0 z-20 flex border-b border-line-strong bg-surface">
          <div className="sticky left-0 z-10 shrink-0 border-r border-line bg-surface" style={{ width: "var(--nw)" }}>
            <TimeNav part="start" node={hostNode} first={first} last={last} cw={cw} now={date === clock.today ? clock.minutes / 30 : undefined} inset={props.endInset} />
          </div>
          <TimeRuler first={first} last={last} cw={cw} node={hostNode} need={need} />
          <TimeNav part="end" node={hostNode} first={first} last={last} cw={cw} inset={props.endInset} />
        </div>

        {sections.map((section) => (
          <div key={section.title} role="rowgroup">
            {(sections.length > 1 || section.onClear) && (
              <div className="flex border-b border-line bg-surface-2">
                <div
                  className="sticky left-0 z-10 flex shrink-0 items-center gap-1.5 border-r border-line bg-surface-2 px-3 py-1 text-[11px] font-semibold tracking-wide text-ink-2 uppercase"
                  style={{ width: "var(--nw)" }}
                >
                  <span>
                    {section.title} <span className="font-normal text-ink-3">{section.rows.length}</span>
                  </span>
                  {section.onClear && (
                    <button
                      type="button"
                      onClick={section.onClear}
                      aria-label={section.clearLabel ?? "Remove"}
                      title={section.clearLabel ?? "Remove"}
                      className="-my-1 flex size-6 items-center justify-center rounded-md text-ink-3 normal-case transition-colors hover:bg-line hover:text-ink active:bg-line-strong"
                    >
                      <X className="size-3.5" aria-hidden />
                    </button>
                  )}
                </div>
              </div>
            )}
            {section.rows.map((row) => {
              const index = rowIndex++;
              return (
                <Row
                  key={`${section.title}-${row.id}`}
                  row={row}
                  rowIndex={index}
                  date={date}
                  today={clock.today}
                  nowIndex={clock.nowIndex}
                  first={first}
                  last={last}
                  need={need}
                  selection={selection?.roomId === row.id ? selection : null}
                  marks={marksByRoom.get(row.id)}
                  favourite={props.isFavourite(row.id)}
                  focused={focusId === row.id}
                  compact={compact}
                  narrow={narrow}
                  cw={cw}
                  onToggleFavourite={props.onToggleFavourite}
                  onOpenRoom={props.onOpenRoom}
                  onRetry={props.onRetry}
                />
              );
            })}
          </div>
        ))}

        <TimeMarker date={date} today={clock.today} at={clock.minutes / 30} first={first} last={last} board />
      </div>
      <Tip host={host} />
    </div>
  );
}
