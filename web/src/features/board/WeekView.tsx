import { type QueryClient, type UseQueryResult, useQueries, useQuery, useQueryClient } from "@tanstack/react-query";
import clsx from "clsx";
import { ChevronLeft, ChevronRight, RefreshCw, X } from "lucide-react";
import { type KeyboardEvent, type PointerEvent, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { api, keys, type Option, type ScheduleReply } from "../../lib/api";
import { allowedRun, remainingSlots } from "../../lib/limits";
import { useNow } from "../../lib/hooks";
import { addDays, dayMonth, durationLabel, friendlyDate, indexToTime, weekdayShort } from "../../lib/time";
import { Button, IconButton, Notice, Spinner } from "../../ui/kit";
import { DAY_START, ScheduleCells, slotWidth, SelectionBar, TimeMarker, TimeNav, TimeRuler, Tip } from "./Grid";
import { Legend } from "./Legend";
import { gridView, scrollGridTo } from "./scroll";
import { useTouchHold } from "../../lib/hold";
import { bookableRun, type Clock, myRanges, openRange, segments } from "./model";

/** A stretch of free time on one day, chosen in the week view. `to` is exclusive. */
export interface WeekPick {
  date: string;
  from: number;
  to: number;
}

export interface WeekViewProps {
  room: Option;
  /** First day shown, YYYY-MM-DD. */
  from: string;
  /** Called with the chosen time when the person continues; the booking panel takes it from there. */
  onPick: (pick: WeekPick) => void;
}

/** Width of the day column, in pixels. */
const DAY_WIDTH = 92;
/** Shown when nothing in the week is open: 08:00 to 20:00. */
const FALLBACK = { first: 16, last: 40 };

/** How long a day's availability counts as fresh, the same as on the board. */
const STALE_MS = 45_000;

interface WeekDay {
  date: string;
  cells: string;
  info: Record<string, string[]>;
  /** Not here yet. */
  loading: boolean;
  error?: string;
}

/** The room's day from a board load of the same date, so a day the board already has is drawn without asking FBS. */
function fromBoard(client: QueryClient, id: string, date: string): { data: ScheduleReply; at: number } | undefined {
  for (const query of client.getQueryCache().findAll({ queryKey: ["schedule", date] })) {
    const data = query.state.data as ScheduleReply | undefined;
    const room = data?.rooms.find((r) => r.id === id);
    if (data && room) return { data: { ...data, rooms: [room] }, at: query.state.dataUpdatedAt };
  }
  return undefined;
}

const width = (slots: number) => `calc(${slots} * var(--cw))`;

/**
 * One room across seven days, drawn and chosen like the board: drag across free time with a mouse, or tap where it
 * starts and then where it ends. Arrow keys move between slots, Enter chooses one, and Shift with an arrow changes
 * the length. The chosen time goes to the booking panel, which shows the review before anything is booked.
 */
export function WeekView({ room, from, onPick }: WeekViewProps) {
  const now = useNow();
  const clock: Clock = useMemo(() => ({ today: now.today, nowIndex: now.nowIndex }), [now.today, now.nowIndex]);
  const [start, setStart] = useState(from);
  useEffect(() => setStart(from), [from]);
  const [sel, setSel] = useState<WeekPick | null>(null);
  useEffect(() => setSel(null), [room.id, start]);

  // One request per day, since FBS answers for one date at a time. Each day is drawn as soon as it arrives,
  // and they are asked for in date order, so today comes first.
  const client = useQueryClient();
  const dates = useMemo(() => Array.from({ length: 7 }, (_, i) => addDays(start, i)), [start]);
  const combine = useCallback(
    (results: UseQueryResult<ScheduleReply>[]) => {
      const days: WeekDay[] = results.map((r, i) => {
        const got = r.data?.rooms.find((x) => x.id === room.id) ?? r.data?.rooms[0];
        return {
          date: dates[i]!,
          cells: got?.cells ?? "-".repeat(48),
          info: got?.info ?? {},
          loading: !r.data && !r.error,
          error: r.data ? undefined : r.error?.message,
        };
      });
      const failed = results.filter((r) => !r.data && r.error);
      return {
        days,
        loaded: days.filter((d) => !d.loading).length,
        failed: failed.length,
        retrying: failed.some((r) => r.isFetching),
        retry: (i?: number) => {
          for (const [k, r] of results.entries()) if ((i === undefined || i === k) && r.error) void r.refetch();
        },
      };
    },
    [dates, room.id],
  );
  const week = useQueries({
    queries: dates.map((date) => ({
      queryKey: keys.weekDay(room.id, date),
      queryFn: ({ signal }) => api.schedule(date, [room.id], false, "visible", signal),
      retry: false,
      staleTime: STALE_MS,
      initialData: () => fromBoard(client, room.id, date)?.data,
      initialDataUpdatedAt: () => fromBoard(client, room.id, date)?.at,
    })),
    combine,
  });
  const bookings = useQuery({ queryKey: keys.bookings(), queryFn: () => api.bookings(), staleTime: 60_000 });
  const days = week.days;
  const done = week.loaded === days.length;
  const allFailed = week.failed === days.length;
  const { first, last } = useMemo(() => openRange(days.filter((d) => !d.loading && !d.error), FALLBACK), [days]);
  const cols = last - first;
  const today = clock.today;
  const canGoBack = start > today;
  const previous = addDays(start, -7) < today ? today : addDays(start, -7);

  const host = useRef<HTMLDivElement>(null);
  const [hostNode, setHostNode] = useState<HTMLDivElement | null>(null);
  const setHost = useCallback((node: HTMLDivElement | null) => {
    host.current = node;
    setHostNode(node);
  }, []);
  const [cw, setCw] = useState(0);
  useLayoutEffect(() => {
    const node = host.current;
    if (!node) return;
    const fit = () => {
      const next = slotWidth(node.clientWidth - DAY_WIDTH, cols, true, node.clientWidth < 640);
      const before = gridView(node, first);
      node.style.setProperty("--cw", `${next}px`);
      node.style.setProperty("--nw", `${DAY_WIDTH}px`);
      if (before.cw !== next) node.scrollLeft = (before.first - first) * next;
      setCw(next);
    };
    fit();
    const observer = new ResizeObserver(fit);
    observer.observe(node);
    return () => observer.disconnect();
  }, [cols, first, allFailed]);
  useLayoutEffect(() => {
    if (!hostNode) return;
    const morning = Math.max(DAY_START, first);
    const at = dates.includes(now.today) ? Math.max(now.nowIndex, morning) : morning;
    scrollGridTo(hostNode, first, at - at % 2, false);
    // Start each week once and leave the user's scroll position alone as the clock advances.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dates, first, hostNode]);

  const allowances = useMemo(() => new Map(dates.map((date) =>
    [date, remainingSlots(bookings.data?.bookings ?? [], room.name, date)] as const
  )), [dates, room.name, bookings.data]);

  const dayOf = (date: string) => days.find((d) => d.date === date);
  const freeRunAt = (date: string, index: number) => {
    const day = dayOf(date);
    return day && !day.loading && !day.error ? bookableRun(day.cells, index, date, clock) : undefined;
  };

  const runAt = (date: string, anchor: number) => {
    const run = freeRunAt(date, anchor);
    return run && allowedRun(run, anchor, allowances.get(date) ?? Infinity);
  };

  // A chosen time that has since been booked by someone else, or has started, is dropped.
  useEffect(() => {
    if (!sel) return;
    const run = runAt(sel.date, sel.from);
    if (!run) setSel(null);
    else if (sel.to > run.to) setSel({ ...sel, to: run.to });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sel, days, clock, allowances]);

  /** A tap or click on a free half hour stretches the chosen time to it on the same free stretch, or starts again there. */
  const tap = (date: string, index: number) => {
    const run = freeRunAt(date, index);
    if (!run || allowances.get(date) === 0) return;
    if (sel && sel.date === date && sel.from === index && sel.to === index + 1) return setSel(null);
    const sameStretch = sel && sel.date === date && sel.from >= run.from && sel.to <= run.to;
    if (sameStretch && (index < sel.from || index >= sel.to)) {
      const anchor = index < sel.from ? sel.to - 1 : sel.from;
      const bounds = runAt(date, anchor);
      if (bounds) setSel({ date, from: Math.max(bounds.from, Math.min(index, anchor)), to: Math.min(bounds.to, Math.max(index, anchor) + 1) });
    } else setSel({ date, from: index, to: index + 1 });
  };

  const drag = useRef<{ date: string; anchor: number; run: { from: number; to: number }; track: HTMLElement; moved: boolean; from: number; to: number } | null>(null);
  const skipClick = useRef(false);
  const indexAt = (track: HTMLElement, clientX: number) => {
    const rect = track.getBoundingClientRect();
    return first + Math.floor(((clientX - rect.left) / rect.width) * cols);
  };

  /** Moves the dragged end to the half hour under the pointer, inside the free stretch the drag started on. */
  const dragTo = (clientX: number) => {
    const d = drag.current;
    if (!d) return;
    const at = Math.max(d.run.from, first, Math.min(d.run.to - 1, last - 1, indexAt(d.track, clientX)));
    if (at !== d.anchor) d.moved = true;
    const from = Math.min(d.anchor, at);
    const to = Math.max(d.anchor, at) + 1;
    if (!d.moved || (from === d.from && to === d.to)) return;
    d.from = from;
    d.to = to;
    setSel({ date: d.date, from, to });
  };

  /** Ends a drag. `still` runs when the pointer never moved, which makes the press a click or a tap. */
  const endDrag = (still?: (d: NonNullable<typeof drag.current>) => void) => {
    const d = drag.current;
    drag.current = null;
    if (!d) return;
    if (!d.moved) still?.(d);
    skipClick.current = true;
    setTimeout(() => (skipClick.current = false), 0);
    d.track.querySelector<HTMLElement>(`[data-col="${d.anchor}"]`)?.focus({ preventScroll: true });
  };

  const holdTouch = useTouchHold(hostNode);

  // As on the board: a mouse drags at once, a finger or pen holds first, and the ends can be taken by either.
  const onPointerDown = (e: PointerEvent<HTMLDivElement>) => {
    e.currentTarget.dataset["pointer"] = "";
    if (e.button !== 0) return;
    const touch = e.pointerType !== "mouse";
    const target = e.target as HTMLElement;
    const rowEl = target.closest<HTMLElement>("[data-date]");
    const track = rowEl?.querySelector<HTMLElement>("[data-track]");
    const date = rowEl?.dataset["date"];
    if (!date || !track) return;
    const handle = sel?.date === date ? target.closest<HTMLElement>("[data-handle]")?.dataset["handle"] : undefined;
    const cell = target.closest<HTMLElement>("[data-free]");
    let anchor: number;
    if (handle && sel) anchor = handle === "start" ? sel.to - 1 : sel.from;
    else if (cell) anchor = indexAt(track, e.clientX);
    else return;
    const run = runAt(date, anchor);
    if (!run) return;

    if (touch && !handle) {
      holdTouch(e.nativeEvent, cell!, {
        start: () => {
          drag.current = { date, anchor, run, track, moved: false, from: anchor, to: anchor + 1 };
          setSel({ date, from: anchor, to: anchor + 1 });
        },
        move: dragTo,
        end: () => endDrag(),
      });
      return;
    }

    e.preventDefault();
    const held = handle && sel ? { from: sel.from, to: sel.to } : { from: anchor, to: anchor + 1 };
    // A mouse on an edge is dragging from the first pixel; a finger on a knob may still be tapping the slot under it.
    drag.current = { date, anchor, run, track, moved: Boolean(handle) && !touch, ...held };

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
        if (!handle) return tap(d.date, d.anchor);
        // A tap on a knob is a tap on the half hour beneath it, unless that half hour is already chosen.
        const at = indexAt(d.track, lastX);
        if (at < d.from || at >= d.to) tap(d.date, at);
      });
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", up);
  };

  // Touch taps and the keyboard arrive here; mouse clicks were already handled with the drag.
  const onClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if (skipClick.current) return;
    const cell = (e.target as HTMLElement).closest<HTMLElement>("[data-free]");
    const date = cell?.closest<HTMLElement>("[data-date]")?.dataset["date"];
    if (!cell || !date || !runAt(date, Number(cell.dataset["col"]))) return;
    const index = Number(cell.dataset["col"]);
    // Enter or Space chooses that half hour on its own; Shift and the arrows make it longer.
    if (e.detail === 0) setSel({ date, from: index, to: index + 1 });
    else tap(date, index);
  };

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (!["Shift", "Meta", "Control", "Alt"].includes(e.key)) delete e.currentTarget.dataset["pointer"];
    const el = (e.target as HTMLElement).closest<HTMLElement>("[data-nav]");
    const node = host.current;
    if (node && (e.key === "[" || e.key === "]") && !e.ctrlKey && !e.metaKey && !e.altKey) {
      e.preventDefault();
      e.stopPropagation();
      scrollGridTo(node, first, Math.round(gridView(node, first).first) + (e.key === "]" ? 4 : -4));
      return;
    }
    if (!el || !node) return;
    const r = el.dataset["row"];
    if (e.key === "Home" || e.key === "End") {
      e.preventDefault();
      const inRow = [...node.querySelectorAll<HTMLElement>(`[data-nav][data-row="${r}"]`)];
      (e.key === "Home" ? inRow[0] : inRow.at(-1))?.focus();
      return;
    }
    if (!e.key.startsWith("Arrow")) return;
    e.preventDefault();
    const c = Number(el.dataset["col"]);
    const horizontal = e.key === "ArrowLeft" || e.key === "ArrowRight";
    const dir = e.key === "ArrowRight" || e.key === "ArrowDown" ? 1 : -1;
    const date = el.closest<HTMLElement>("[data-date]")?.dataset["date"];

    if (e.shiftKey && horizontal && sel && sel.date === date) {
      const run = runAt(sel.date, sel.from);
      const to = sel.to + dir;
      if (run && to > sel.from && to <= run.to) setSel({ ...sel, to });
      return;
    }
    let next: HTMLElement | undefined;
    if (horizontal) {
      const inRow = [...node.querySelectorAll<HTMLElement>(`[data-nav][data-row="${r}"]`)].sort((a, b) => Number(a.dataset["col"]) - Number(b.dataset["col"]));
      next = inRow[inRow.indexOf(el) + dir];
    } else {
      for (let row = Number(r) + dir; row >= 0 && row < days.length && !next; row += dir) {
        const options = [...node.querySelectorAll<HTMLElement>(`[data-nav][data-row="${row}"]`)];
        next = options.sort((a, b) => Math.abs(Number(a.dataset["col"]) - c) - Math.abs(Number(b.dataset["col"]) - c))[0];
      }
    }
    next?.focus();
  };

  // The week is one Tab stop, on a free slot when there is one; the arrow keys move inside it.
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

  const onFocus = (e: React.FocusEvent<HTMLDivElement>) => {
    const el = (e.target as HTMLElement).closest<HTMLElement>("[data-nav]");
    if (!el) return;
    host.current?.querySelectorAll('[data-nav][tabindex="0"]').forEach((other) => other !== el && other.setAttribute("tabindex", "-1"));
    el.setAttribute("tabindex", "0");
  };

  const anyFree = days.some((day) => !day.loading && !day.error && [...day.cells].some((_, i) => runAt(day.date, i)));
  const nowAt = now.minutes / 30;

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="font-medium">
          {friendlyDate(start, today)} – {dayMonth(addDays(start, 6))}
        </p>
        <div className="flex items-center gap-1">
          <IconButton label="Previous week" disabled={!canGoBack} onClick={() => setStart(previous)}>
            <ChevronLeft className="size-4" />
          </IconButton>
          <Button size="sm" disabled={start === today} onClick={() => setStart(today)}>
            This week
          </Button>
          <IconButton label="Next week" onClick={() => setStart(addDays(start, 7))}>
            <ChevronRight className="size-4" />
          </IconButton>
        </div>
      </div>

      {allFailed && (
        <Notice
          tone="danger"
          title={`Could not load ${room.name}`}
          action={
            <Button size="sm" icon={<RefreshCw className="size-3.5" />} busy={week.retrying} onClick={() => week.retry()}>
              Try again
            </Button>
          }
        >
          {days[0]?.error}
        </Notice>
      )}

      {!allFailed && (
        <div
          ref={setHost}
          role="grid"
          data-board
          aria-label={`${room.name}, week from ${friendlyDate(start, today)}. Arrow keys move between slots, Enter chooses one, Shift and arrows change the length.`}
          className="scroll-thin relative scroll-pl-[var(--nw)] overflow-x-auto overscroll-x-contain rounded-panel border border-line bg-surface select-none"
          onPointerDown={onPointerDown}
          onClick={onClick}
          onKeyDown={onKeyDown}
          onFocus={onFocus}
          onBlur={(e) => {
            if (e.relatedTarget && !e.currentTarget.contains(e.relatedTarget)) delete e.currentTarget.dataset["pointer"];
          }}
        >
          <div className="relative w-max min-w-full">
            <div role="row" className="flex border-b border-line-strong">
              <div className="sticky left-0 z-10 shrink-0 border-r border-line bg-surface" style={{ width: DAY_WIDTH }}>
                <span className="sr-only">Day</span>
                <TimeNav part="start" node={hostNode} first={first} last={last} cw={cw} now={dates.includes(today) ? now.minutes / 30 : undefined} />
              </div>
              <TimeRuler first={first} last={last} cw={cw} node={hostNode} />
              <TimeNav part="end" node={hostNode} first={first} last={last} cw={cw} />
            </div>

            {days.map((day, r) => {
              const mine = bookings.data ? myRanges(bookings.data.bookings, room.id, room.name, day.date) : [];
              const segs = segments(day, day.date, clock, first, last, mine);
              const name = `${weekdayShort(day.date)} ${dayMonth(day.date)}`;
              const chosen = sel?.date === day.date ? sel : null;
              const isToday = day.date === today;
              return (
                <div key={day.date} role="row" data-date={day.date} className="flex border-b border-line last:border-b-0">
                  <div
                    role="rowheader"
                    className={clsx("sticky left-0 z-10 flex shrink-0 flex-col justify-center border-r border-line px-2.5 leading-tight", isToday ? "bg-brand-soft" : "bg-surface")}
                    style={{ width: DAY_WIDTH }}
                  >
                    <span className="text-[13px] font-semibold">{weekdayShort(day.date)}</span>
                    {allowances.get(day.date) === 0 && <span className="text-[10px] text-ink-2">Daily limit reached</span>}
                    <span className={clsx("text-[11px]", isToday ? "font-medium text-brand" : "text-ink-3")}>{isToday ? "Today" : dayMonth(day.date)}</span>
                  </div>
                  <div
                    data-track
                    className="relative h-11 shrink-0 bg-surface-2/60"
                    style={{
                      width: width(cols),
                      backgroundImage: "linear-gradient(to left, var(--line) 1px, transparent 1px)",
                      backgroundSize: "calc(var(--cw) * 2) 100%",
                      backgroundPosition: `calc(${first % 2} * var(--cw)) 0`,
                    }}
                  >
                    {day.loading ? (
                      <div role="gridcell" className="absolute inset-0">
                        <div aria-hidden className="skeleton absolute inset-x-2 inset-y-2" />
                        <span className="sr-only">{name}, loading</span>
                      </div>
                    ) : day.error ? (
                      <div role="gridcell" className="absolute inset-0 flex items-center gap-2 px-3 text-[12px]">
                        <span className="text-danger">Could not load this day.</span>
                        <button
                          type="button"
                          className="rounded px-1 font-medium text-brand underline-offset-2 hover:underline active:opacity-70"
                          aria-label={`Try ${name} again`}
                          onClick={() => week.retry(r)}
                        >
                          Try again
                        </button>
                      </div>
                    ) : (
                      <ScheduleCells segs={segs} rowIndex={r} name={name} first={first} selection={chosen} freeDisabled={allowances.get(day.date) === 0} />
                    )}
                    <TimeMarker date={day.date} today={today} at={nowAt} first={first} last={last} />
                    <SelectionBar selection={chosen} first={first} last={last} cw={cw} />
                  </div>
                </div>
              );
            })}
          </div>
          <Tip host={host} />
        </div>
      )}

      {!allFailed && (
        <div aria-live="polite">
          {sel ? (
            <div className="rise flex flex-wrap items-center gap-x-3 gap-y-2 rounded-panel border border-line-strong bg-surface py-2 pr-2 pl-3 shadow-sm" role="region" aria-label="Chosen time">
              <div className="min-w-0 flex-1">
                <p className="font-semibold">
                  {friendlyDate(sel.date, today)}, {indexToTime(sel.from)} to {indexToTime(sel.to)}
                </p>
                <p className="text-xs text-ink-2">{durationLabel(sel.to - sel.from)}. {Number.isFinite(allowances.get(sel.date)) ? `You can select up to ${durationLabel(allowances.get(sel.date)!)} for this room type on this day.` : "You can still change it before you book."}</p>
              </div>
              <div className="flex items-center gap-1.5">
                <IconButton label="Clear the chosen time" onClick={() => setSel(null)}>
                  <X className="size-4" />
                </IconButton>
                <Button variant="primary" onClick={() => onPick(sel)}>
                  Continue to booking
                </Button>
              </div>
            </div>
          ) : !done ? (
            <Spinner label={`Getting ${room.name} for the week… ${week.loaded} of ${days.length} days`} />
          ) : (
            <p className="text-[13px] text-ink-2">
              {anyFree ? "Drag across free time to choose it, or tap where it starts and then where it ends." : "No time is available for you to book in this room this week. Try the next week."}
            </p>
          )}
        </div>
      )}

      <Legend />
    </div>
  );
}
