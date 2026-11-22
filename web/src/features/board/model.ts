import { CELL, type MyBooking, type Priority, type RoomDay } from "../../lib/api";
import { indexToTime, timeToIndex } from "../../lib/time";

/** Pure rules for the availability board. No React here, so they are easy to test. */

export type Kind = "free" | "booked" | "pending" | "unavailable" | "closed" | "mine" | "past";

export interface Segment {
  kind: Kind;
  from: number;
  /** Exclusive. */
  to: number;
  info: string[];
}

export interface Clock {
  today: string;
  nowIndex: number;
}

export interface Need {
  /** Half-hour slots wanted in one stretch. */
  slots: number;
  /** Earliest start, inclusive. */
  from: number;
  /** Latest end, exclusive. */
  to: number;
}

/** The day the page params ask for: a valid date from today on, else today. */
export function dateOf(params: Record<string, string>, today: string): string {
  const date = params["date"] ?? "";
  return /^\d{4}-\d{2}-\d{2}$/.test(date) && date >= today ? date : today;
}

/** Chosen time carried in the address: "18-21" for 09:00 to 10:30, or "18" for one half hour. */
export function readPick(value: string): { from: number; to: number } | undefined {
  const m = /^(\d{1,2})(?:-(\d{1,2}))?$/.exec(value);
  if (!m) return undefined;
  const from = Number(m[1]);
  const to = m[2] === undefined ? from + 1 : Number(m[2]);
  return from >= 0 && to > from && to <= 48 ? { from, to } : undefined;
}

/** The time the page params ask for. "Any duration" counts as a single half hour. */
export function needOf(params: Record<string, string>): Need {
  return {
    slots: Math.max(1, Number(params["dur"]) || 1),
    from: Number(params["from"]) || 0,
    to: Number(params["to"]) || 48,
  };
}

const KIND: Record<string, Kind> = {
  [CELL.free]: "free",
  [CELL.booked]: "booked",
  [CELL.pending]: "pending",
  [CELL.unavailable]: "unavailable",
  [CELL.closed]: "closed",
  [CELL.none]: "closed",
};

/** FBS will not take a booking for a half hour that has already started. */
export function isPast(index: number, date: string, clock: Clock): boolean {
  return date < clock.today || (date === clock.today && index <= clock.nowIndex);
}

export function isBookable(cells: string, index: number, date: string, clock: Clock): boolean {
  return cells[index] === CELL.free && !isPast(index, date, clock);
}

/** The stretch of bookable slots around `index`, or undefined when it is not bookable. */
export function bookableRun(cells: string, index: number, date: string, clock: Clock): { from: number; to: number } | undefined {
  if (!isBookable(cells, index, date, clock)) return undefined;
  let from = index;
  let to = index + 1;
  while (from > 0 && isBookable(cells, from - 1, date, clock)) from--;
  while (to < cells.length && isBookable(cells, to, date, clock)) to++;
  return { from, to };
}

/** Every start index where `need.slots` bookable half hours fit inside the wanted window. */
export function fittingStarts(cells: string, date: string, clock: Clock, need: Need): number[] {
  const starts: number[] = [];
  let run = 0;
  for (let i = Math.min(need.to, cells.length) - 1; i >= need.from; i--) {
    run = isBookable(cells, i, date, clock) ? run + 1 : 0;
    if (run >= need.slots) starts.push(i);
  }
  return starts.reverse();
}

export function bookableCount(cells: string, date: string, clock: Clock, need: Need): number {
  let n = 0;
  for (let i = need.from; i < Math.min(need.to, cells.length); i++) if (isBookable(cells, i, date, clock)) n++;
  return n;
}

/** Slot ranges of my own active bookings in a room on a date. */
export function myRanges(bookings: MyBooking[], roomId: string, roomName: string, date: string): { from: number; to: number; booking: MyBooking }[] {
  return bookings
    .filter((b) => b.date === date && (b.space_id ? b.space_id === roomId : b.facility === roomName) && !/cancel|withdraw|reject/i.test(b.status))
    .map((b) => ({ from: timeToIndex(b.start), to: timeToIndex(b.end), booking: b }));
}

/**
 * Splits a room's day into drawable pieces between `first` and `last`.
 * Bookable half hours stay one piece each so each can be clicked; everything
 * else is merged into blocks, and a block is split where its note changes so
 * two back-to-back bookings read as two.
 */
export function segments(
  room: Pick<RoomDay, "cells" | "info">,
  date: string,
  clock: Clock,
  first: number,
  last: number,
  mine: { from: number; to: number; booking: MyBooking }[] = [],
): Segment[] {
  const out: Segment[] = [];
  for (let i = first; i < last; i++) {
    const own = mine.find((m) => i >= m.from && i < m.to);
    let kind: Kind = KIND[room.cells[i] ?? CELL.none] ?? "closed";
    let info = room.info[i] ?? [];
    if (own && kind !== "free") {
      kind = "mine";
      info = [`Your booking: ${own.booking.start}-${own.booking.end}`, own.booking.purpose, own.booking.status].filter(Boolean);
    } else if (kind === "free" && isPast(i, date, clock)) {
      kind = "past";
    }
    const prev = out.at(-1);
    const sameNote = prev && prev.info.join("|") === info.join("|");
    if (prev && prev.kind === kind && kind !== "free" && sameNote) prev.to = i + 1;
    else out.push({ kind, from: i, to: i + 1, info });
  }
  return out;
}

/** The first and last slot that is open in any loaded room, widened to whole hours. */
export function openRange(rooms: Iterable<Pick<RoomDay, "cells">>, fallback: { first: number; last: number }): { first: number; last: number } {
  let first = 48;
  let last = 0;
  for (const room of rooms) {
    for (let i = 0; i < room.cells.length; i++) {
      const c = room.cells[i];
      if (c !== CELL.free && c !== CELL.booked && c !== CELL.pending) continue;
      if (i < first) first = i;
      if (i + 1 > last) last = i + 1;
    }
  }
  if (first >= last) return fallback;
  return { first: Math.min(first - (first % 2), fallback.first), last: Math.max(last + (last % 2), fallback.last) };
}

/** Half hours shown at once when the board is not on "Whole day": long enough for any usual booking. */
export const WINDOW_SLOTS = 16;

/** Where the 8-hour window starts by default: the wanted range, else now (today) or 08:00, on a whole hour. */
export function defaultWindowStart(date: string, clock: Clock, need: Need): number {
  const start = need.from > 0 ? need.from : date === clock.today ? clock.nowIndex : 16;
  return start - (start % 2);
}

/** Keeps a window of `size` slots inside the open hours. */
export function clampWindow(start: number, range: { first: number; last: number }, size = WINDOW_SLOTS): { first: number; last: number } {
  const first = Math.max(range.first, Math.min(start, range.last - size));
  return { first, last: Math.min(range.last, first + size) };
}

export interface Leg {
  roomId: string;
  roomName: string;
  from: number;
  /** Exclusive. */
  to: number;
}

/** Rooms in the same building share the first word of their name ("LKCSB GSR 2-1"). */
const area = (name: string) => name.trim().split(/\s+/)[0] ?? "";

/**
 * Covers `need.slots` half hours back to back using more than one room, for
 * when no single room is free that long. Picks the fewest room changes, then
 * the earliest start; between equal choices it stays in the same building.
 * Returns undefined when even a chain cannot cover the time.
 */
export function planAcrossRooms(rooms: { id: string; name: string; cells: string }[], date: string, clock: Clock, need: Need): Leg[] | undefined {
  // reach[r][i]: where room r's bookable stretch starting at slot i ends (i itself when not bookable).
  const reach = rooms.map((room) => {
    const ends = Array<number>(49).fill(0);
    ends[48] = 48;
    for (let i = 47; i >= 0; i--) ends[i] = isBookable(room.cells, i, date, clock) ? ends[i + 1]! : i;
    return ends;
  });
  let best: Leg[] | undefined;
  for (let start = Math.max(0, need.from); start + need.slots <= Math.min(48, need.to); start++) {
    const end = start + need.slots;
    const legs: Leg[] = [];
    let at = start;
    while (at < end && (!best || legs.length < best.length)) {
      let pick = -1;
      for (let r = 0; r < rooms.length; r++) {
        const to = Math.min(reach[r]![at]!, end);
        if (to <= at) continue;
        const bestTo = pick < 0 ? at : Math.min(reach[pick]![at]!, end);
        const last = legs.at(-1);
        const nearer = last !== undefined && area(rooms[r]!.name) === area(last.roomName) && area(rooms[pick]?.name ?? "") !== area(last.roomName);
        if (to > bestTo || (to === bestTo && nearer)) pick = r;
      }
      if (pick < 0) break;
      const to = Math.min(reach[pick]![at]!, end);
      legs.push({ roomId: rooms[pick]!.id, roomName: rooms[pick]!.name, from: at, to });
      at = to;
    }
    if (at === end && (!best || legs.length < best.length)) best = legs;
    if (best?.length === 1) break;
  }
  if (!best) return undefined;
  // Avoid a stub at the end ("then 30 minutes somewhere else") where the next room is free earlier.
  const cellsOf = new Map(rooms.map((room) => [room.id, room.cells]));
  for (let i = best.length - 1; i > 0; i--) {
    const leg = best[i]!;
    const prev = best[i - 1]!;
    while (leg.to - leg.from < 2 && prev.to - prev.from > 2 && isBookable(cellsOf.get(leg.roomId)!, leg.from - 1, date, clock)) {
      leg.from--;
      prev.to--;
    }
  }
  return best;
}

export const KIND_LABEL: Record<Kind, string> = {
  free: "Free",
  booked: "Booked",
  pending: "Pending approval",
  unavailable: "Unavailable",
  closed: "Closed",
  mine: "Your booking",
  past: "Already passed",
};

export const rangeLabel = (from: number, to: number) => `${indexToTime(from)}-${indexToTime(to)}`;

export interface Selection {
  roomId: string;
  roomName: string;
  from: number;
  /** Exclusive. */
  to: number;
}

/** How far a room search that FBS caps at 50 rooms has got, as the person reads it. */
export const partsDone = (progress?: { done: number; total: number }) => (progress ? `${progress.done} of ${progress.total} parts done.` : "");

export interface Wait {
  title: string;
  detail: string;
}

/**
 * What the person is told while the board has nothing to show yet. `onScreen` is false in the
 * quick-book view, where there is no board and the first room that has the time free is shown at once.
 */
export function waitFor(
  what: "filters" | "rooms" | "availability",
  opts: { progress?: { done: number; total: number }; sessionKnown?: boolean; onScreen?: boolean } = {},
): Wait {
  if (what === "filters") {
    return { title: "Getting the buildings and facility types…", detail: "FBS answers one request at a time, so this takes a few seconds." };
  }
  if (what === "rooms") {
    const base = "FBS lists 50 rooms at a time, so a long list takes several requests. It is remembered for next time.";
    return { title: "Finding the rooms that match…", detail: [base, partsDone(opts.progress)].filter(Boolean).join(" ") };
  }
  return {
    title: opts.sessionKnown === false ? "Signing in and checking which rooms are free…" : "Checking which rooms are free…",
    detail: opts.onScreen === false ? "The best match shows as soon as a room has the time free." : "The top rooms come first. The rest fill in after.",
  };
}

/**
 * How urgent one chunk of rooms is: the first two chunks load ahead of background work,
 * and the rest follow from top to bottom.
 */
export function chunkPriority(index: number): Priority {
  return index < 2 ? "visible" : "bulk";
}

export interface Suggestion {
  roomId: string;
  roomName: string;
  from: number;
  /** Exclusive. */
  to: number;
  /** Where the room's free stretch ends, so the person can see when there is room to stay longer. */
  until: number;
  favourite: boolean;
}

/**
 * Each room's earliest opening of `need.slots` inside the wanted window, soonest first. Between
 * equal starts a favourite comes first, then the room free for longer, then by name.
 */
export function suggestRooms(
  rooms: { id: string; name: string; cells: string; favourite?: boolean }[],
  date: string,
  clock: Clock,
  need: Need,
): Suggestion[] {
  return rooms
    .flatMap((room) => {
      const from = fittingStarts(room.cells, date, clock, need)[0];
      if (from === undefined) return [];
      const until = bookableRun(room.cells, from, date, clock)!.to;
      return [{ roomId: room.id, roomName: room.name, from, to: from + need.slots, until, favourite: Boolean(room.favourite) }];
    })
    .sort((a, b) => a.from - b.from || Number(b.favourite) - Number(a.favourite) || b.until - a.until || a.roomName.localeCompare(b.roomName));
}

/** The longest stretch shorter than `need.slots` that some room has free in the window, and how many rooms have it. */
export function shorterThatFits(rooms: { cells: string }[], date: string, clock: Clock, need: Need): { slots: number; rooms: number } | undefined {
  for (let slots = need.slots - 1; slots >= 1; slots--) {
    const count = rooms.filter((room) => fittingStarts(room.cells, date, clock, { ...need, slots }).length > 0).length;
    if (count > 0) return { slots, rooms: count };
  }
  return undefined;
}

/** Start times worth offering: inside the open hours, leaving room for `slots`, and not already begun today. */
export function startTimes(date: string, clock: Clock, range: { first: number; last: number }, slots: number): number[] {
  const out: number[] = [];
  const first = date === clock.today ? Math.max(range.first, clock.nowIndex + 1) : range.first;
  for (let i = first; i + slots <= range.last; i++) out.push(i);
  return out;
}
