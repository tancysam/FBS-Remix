import { type QueryClient, type UseQueryResult, useQueries, useQuery, useQueryClient } from "@tanstack/react-query";
import clsx from "clsx";
import { ChevronLeft, ChevronRight, RefreshCw, X } from "lucide-react";
import { type KeyboardEvent, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { api, keys, type Option, type ScheduleReply } from "../../lib/api";
import { allowedRun, slotsLeft } from "../../lib/limits";
import { useAccount, useNow } from "../../lib/hooks";
import { addDays, dayMonth, durationLabel, friendlyDate, indexToTime, weekdayShort } from "../../lib/time";
import { Button, IconButton, Notice, Spinner } from "../../ui/kit";
import { DAY_START, ScheduleCells, slotWidth, SelectionBar, TimeMarker, TimeNav, TimeRuler, Tip } from "./Grid";
import { Legend } from "./Legend";
import { gridView, scrollGridTo } from "./scroll";
import { useSlotPicking } from "./picking";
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
  const account = useAccount();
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

  // What is left of the room type's daily allowance caps how far a choice reaches. Staff have none (lib/account.ts).
  const allowances = useMemo(() => new Map(dates.map((date) =>
    [date, slotsLeft(account, bookings.data?.bookings ?? [], room.name, date)] as const
  )), [account, dates, room.name, bookings.data]);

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

  const picking = useSlotPicking({
    host,
    hostNode,
    rowAttr: "date",
    first,
    last,
    rowCount: days.length,
    selection: sel && { key: sel.date, from: sel.from, to: sel.to },
    pickSlots: 1,
    freeRun: freeRunAt,
    limit: (date, run, anchor) => allowedRun(run, anchor, allowances.get(date) ?? Infinity),
    onPick: ({ key, from, to }) => setSel({ date: key, from, to }),
  });

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    const node = host.current;
    // [ and ] show earlier and later hours, as on the board.
    if (node && (e.key === "[" || e.key === "]") && !e.ctrlKey && !e.metaKey && !e.altKey) {
      delete e.currentTarget.dataset["pointer"];
      e.preventDefault();
      e.stopPropagation();
      scrollGridTo(node, first, Math.round(gridView(node, first).first) + (e.key === "]" ? 4 : -4));
      return;
    }
    picking.onKeyDown(e);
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
          {...picking}
          onKeyDown={onKeyDown}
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
