import type { BookingDraft, Filters, RoomQuery } from "../lib/api";
import { diffDays, sgtNow, timeToIndex } from "../lib/time";
import { searchParts } from "../../../src/ids.js";
import {
  baseDay,
  type DemoBooking,
  type DemoClock,
  type DragRun,
  coBookersNeeded,
  DEMO_NOTICES,
  DEMO_PEOPLE,
  DEMO_ROOMS,
  DEMO_USER,
  demoFilters,
  demoSession,
  dragRun,
  matches,
  roomById,
  roomDetails,
  seedBookings,
  seedTasks,
  slotsBetween,
} from "./fixtures";

/** What an edit can change, as in the extension's `src/service.ts`. The demo applies the purpose, use type and times. */
export interface BookingChanges {
  start?: string;
  end?: string;
  purpose?: string;
  useType?: string;
  bookingUsage?: string;
  courseCode?: string;
  event?: string;
  coBookers?: string[];
  sendCalendarInvite?: boolean;
  reason?: string;
}

/**
 * The service behind the demo. It has the same methods, with the same replies, as the extension's `src/service.ts`; answers from the made-up data in
 * `fixtures.ts`, and keeps what the person does (a booking, a cancellation, an answered request) in memory, so a
 * booking made on the board shows up in My bookings. It takes no client and never sees one: there is no way
 * from here to FBS. A method it does not have throws.
 */

type Rec = Record<string, unknown>;

/** What the person did that the tour may be waiting for. */
export type DemoEvent = "booked" | "answered";

export interface DemoOptions {
  /** Told after each confirmed write the tour cares about. */
  onEvent?: (event: DemoEvent) => void;
  /** Today and the current half hour, in Singapore. */
  clock?: () => DemoClock;
  /** The pause that makes loading states show. Tests pass a function that returns at once. */
  delay?: () => Promise<void>;
}

const text = (v: unknown) => (typeof v === "string" ? v.trim() : "");
const needsApproval = (room: { kind: string }) => room.kind === "cr";
const isOff = (status: string) => /cancel|withdraw|reject/i.test(status);

const USE_TYPES = [{ id: "U-PD", name: "Project Discussion" }];

const defaultDelay = () => new Promise<void>((resolve) => setTimeout(resolve, 150 + Math.random() * 250));

/** What the practice service tells the tour: where the free run to drag across is, and a way to start the booking over. */
export interface DemoWorld {
  run: DragRun;
  /** Takes back the bookings made since practice began (and their cost), so the free run can be tried again. True if there were any. */
  undoNewBookings(): boolean;
}

export function createDemoService(options: DemoOptions = {}) {
  const clockNow = options.clock ?? (() => sgtNow());
  const delay = options.delay ?? defaultDelay;
  const start = clockNow();
  let credits: number = DEMO_USER.credits;
  let counter = 100;
  let bookings: DemoBooking[] = seedBookings(start);
  let tasks = seedTasks(start);
  /** Ids of the bookings made since practice began. */
  const made = new Set<string>();
  const world: DemoWorld = {
    run: dragRun(start),
    undoNewBookings() {
      const added = bookings.filter((b) => made.has(b.booking_id));
      for (const b of added) credits += Number(b.fee) || 0;
      bookings = bookings.filter((b) => !added.includes(b));
      return added.length > 0;
    },
  };

  const reply = async <T>(fn: () => T): Promise<T> => {
    await delay();
    return fn();
  };

  /** One room on one day: its usual pattern, plus whatever the person has booked in it. */
  function dayOf(roomId: string, date: string) {
    const index = DEMO_ROOMS.findIndex((r) => r.id === roomId);
    const room = DEMO_ROOMS[index]!;
    const clock = clockNow();
    const run = index === 0 && date === world.run.date ? world.run : undefined;
    const { cells, info } = baseDay(index, diffDays(date, clock.today), run);
    for (const b of bookings) {
      if (b.space_id !== roomId || b.date !== date || isOff(b.status)) continue;
      const { from, to } = slotsBetween(b.start, b.end);
      for (let i = from; i < to; i++) {
        cells[i] = /pending/i.test(b.status) ? "p" : "b";
        info[i] = [`Booking Time: ${b.start} - ${b.end}`, /pending/i.test(b.status) ? "Waiting for approval" : "Booked by you"];
      }
    }
    return { id: room.id, name: room.name, cells: cells.join(""), info };
  }

  function need(id: string): DemoBooking {
    const found = bookings.find((b) => b.booking_id === id);
    if (!found) throw new Error(`Booking ${id} is not in your current bookings.`);
    return found;
  }

  /** The record a preview shows for a booking, in the field names FBS uses. */
  const record = (b: DemoBooking, over: Partial<DemoBooking> = {}): Rec => {
    const m = { ...b, ...over };
    return {
      SpaceBookingID: m.booking_id,
      SpaceID: m.space_id,
      SpaceName: m.facility,
      DateText: m.date,
      StartTime: m.start,
      EndTime: m.end,
      Purpose: m.purpose,
      UseTypeName: m.use_type,
      BookingFee: m.fee,
      BookingReferenceNo: m.reference,
      Status: m.status,
    };
  };

  /** Whether every half hour from `from` to `to` is free. The booking being changed counts its own half hours as free. */
  const wholeDayFree = (roomId: string, date: string, from: number, to: number, ignore?: DemoBooking) => {
    const cells = dayOf(roomId, date).cells;
    const own = ignore ? slotsBetween(ignore.start, ignore.end) : { from: 0, to: 0 };
    for (let i = from; i < to; i++) if (cells[i] !== "f" && !(i >= own.from && i < own.to)) return false;
    return true;
  };

  /** Checks a time against the usual rules: whole half hours, inside opening hours, in the future, free. */
  function checkTime(roomId: string, date: string, startText: string, endText: string, ignore?: DemoBooking) {
    if (!roomById(roomId)) throw new Error("This room is not in the practice list.");
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) throw new Error("Date must look like YYYY-MM-DD.");
    if (!/^\d{1,2}:\d{2}$/.test(startText) || !/^\d{1,2}:\d{2}$/.test(endText)) throw new Error("Times must look like HH:MM.");
    const from = timeToIndex(startText);
    const to = timeToIndex(endText);
    if (to <= from) throw new Error("End time must be after the start time.");
    const clock = clockNow();
    if (date < clock.today || (date === clock.today && from <= clock.nowIndex)) throw new Error("That time has already started. Pick a later one.");
    if (!wholeDayFree(roomId, date, from, to, ignore)) throw new Error("Part of that time is no longer free. Pick another time.");
    return { from, to };
  }

  const service = {
    world,

    async session(_refresh = false) {
      return reply(() => demoSession(clockNow(), credits));
    },

    async filters(building = "", _priority?: unknown) {
      return reply(() => demoFilters(building));
    },

    async rooms(q: RoomQuery & { fresh?: boolean; priority?: unknown; onProgress?: (done: number, total: number) => void }) {
      // Like the real service: one list per building and type pair, joined in the order they were chosen.
      return reply(() => {
        const found = new Map<string, { id: string; name: string }>();
        for (const part of searchParts(q)) {
          for (const r of DEMO_ROOMS) if (matches(r, part) && !found.has(r.id)) found.set(r.id, { id: r.id, name: r.name });
        }
        return { rooms: [...found.values()] };
      });
    },

    // Nothing is kept between visits in practice, so every list is fetched (slowly) and the loading states show.
    remembered: {
      rooms: (_q?: RoomQuery): { rooms: { id: string; name: string }[]; at: number } | undefined => undefined,
      filters: (_building = ""): { filters: Filters; at: number } | undefined => undefined,
    },

    /** SMU's notices (the megaphone). Made up, in the simple HTML FBS keeps its own in. */
    async announcements() {
      return reply(() => ({ announcements: DEMO_NOTICES.map((n) => ({ ...n })) }));
    },

    /** The room a booking is in. The booking rows already carry it; this answers for one that did not. */
    async bookingRoom(bookingId: string, _priority?: unknown) {
      return reply(() => need(text(bookingId)).space_id);
    },

    /** What the edit form chooses from: the room and the use types, with the booking's own. */
    async bookingEditChoices(bookingId: string, _priority?: unknown) {
      return reply(() => {
        const b = need(text(bookingId));
        return { room: b.space_id, use_type: USE_TYPES.find((u) => u.name === b.use_type)?.id ?? "", use_types: USE_TYPES.map((u) => ({ ...u })) };
      });
    },

    /** The co-bookers of one booking. The booking rows already carry them here. */
    async bookingCoBookers(bookingId: string, _priority?: unknown) {
      return reply(() => [...need(text(bookingId)).co_bookers]);
    },

    async roomDetails(id: string, _signal?: AbortSignal) {
      return reply(() => {
        const found = roomById(id);
        if (!found) throw new Error("This room is not in the practice list.");
        return roomDetails(found) as unknown as Rec;
      });
    },

    async schedule(date: string, roomIds: string[], _fresh = false, _priority?: unknown, signal?: AbortSignal) {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) throw new Error("Date must look like YYYY-MM-DD.");
      const ids = [...new Set((Array.isArray(roomIds) ? roomIds : []).map(text).filter(Boolean))];
      if (ids.length === 0 || ids.length > 10) throw new Error("Give between 1 and 10 room ids.");
      return reply(() => {
        signal?.throwIfAborted();
        const clock = clockNow();
        return {
          date,
          today: clock.today,
          nowIndex: clock.nowIndex,
          rooms: ids.filter((id) => roomById(id)).map((id) => dayOf(id, date)),
          fetchedAt: Date.now(),
        };
      });
    },

    async coBookers(q: { spaceId: string; date: string; start: string; end: string; search?: string; useType?: string }) {
      return reply(() => {
        const found = roomById(text(q.spaceId));
        if (!found) throw new Error("Room is missing.");
        // As src/service.ts: every word, split on spaces and commas, somewhere in the name or email, in any order.
        const words = text(q.search).toLowerCase().split(/[\s,]+/).filter(Boolean);
        return {
          required: coBookersNeeded(found),
          matches: DEMO_PEOPLE.filter((p) => words.every((w) => `${p.name} ${p.email}`.toLowerCase().includes(w))).map((p) => ({
            id: p.id,
            label: `${p.name} <${p.email}>`,
            credits: p.credits,
          })),
        };
      });
    },

    async book(b: BookingDraft, confirm: boolean = false): Promise<Rec> {
      const sure = confirm === true;
      return reply(() => {
        const found = roomById(text(b.spaceId));
        if (!found) throw new Error("Room is missing.");
        const times = checkTime(found.id, text(b.date), text(b.start), text(b.end));
        const purpose = text(b.purpose);
        const useType = USE_TYPES.find((u) => u.id === text(b.useType) || u.name === text(b.useType)) ?? (text(b.useType) ? undefined : USE_TYPES[0]);
        if (!useType) throw new Error("Choose one of the listed use types.");
        const fee = ((times.to - times.from) / 2) * found.rate;
        const needed = coBookersNeeded(found);
        const wanted = Array.isArray(b.coBookers) ? b.coBookers.map(text) : [];
        if (wanted.some((w) => !w)) throw new Error("A co-booker is blank.");
        const people = wanted.map((w) => DEMO_PEOPLE.find((p) => p.email.toLowerCase() === w.toLowerCase() || p.name.toLowerCase() === w.toLowerCase()));
        if (people.some((p) => !p)) throw new Error("Choose co-bookers from the list.");
        const approval = needsApproval(found);
        const line = {
          facility: found.name,
          date: text(b.date),
          start: text(b.start),
          end: text(b.end),
          purpose,
          use_type: useType.name,
          fee: fee.toFixed(2),
          co_bookers: people.map((p) => `${p!.name} <${p!.email}>`),
          needs_approval: approval,
        };
        const choices = {
          use_types: USE_TYPES,
          booking_usages: [],
          course_codes: [],
          events: [],
          academic_use_type: "",
          co_bookers_required: needed,
          needs_approval: approval,
        };
        const missing = [
          ...(purpose ? [] : ["purpose"]),
          ...(needed !== wanted.length ? [`co_bookers (exactly ${needed} needed, ${wanted.length} given)`] : []),
        ];
        if (missing.length > 0 || !sure) {
          return {
            status: missing.length > 0 ? "needs_input" : "preview",
            booked: false,
            ...(missing.length > 0 ? { missing } : {}),
            would_book: [line],
            options: choices,
            next: missing.length > 0 ? "Supply the missing fields and call again." : "Nothing has been booked. Call again with confirm=true to submit this booking.",
          };
        }
        if (fee > credits) {
          return { status: "rejected", booked: false, errors: ["You do not have enough e-credits for this booking."] };
        }
        counter += 1;
        const created: DemoBooking = {
          booking_id: `SB-${counter}`,
          space_id: found.id,
          booking_for_id: "P-0",
          reference: `BK-${20400 + counter}`,
          facility: found.name,
          date: line.date,
          start: line.start,
          end: line.end,
          status: approval ? "Pending approval" : "Confirmed",
          purpose,
          use_type: useType.name,
          fee: line.fee,
          co_bookers: line.co_bookers,
          co_booker: false,
          booked_by: "DEMO USER",
        };
        bookings = [...bookings, created];
        made.add(created.booking_id);
        credits -= fee;
        options.onEvent?.("booked");
        return {
          status: "booked",
          booked: true,
          bookings: [{ reference: created.reference, state: created.status, facility: created.facility, date: created.date, start: created.start, end: created.end, fee: created.fee }],
        };
      });
    },

    async bookings(search = "") {
      return reply(() => {
        const term = text(search).toLowerCase();
        const list = bookings.filter((b) => !term || [b.facility, b.purpose, b.reference, b.date].some((v) => v.toLowerCase().includes(term)));
        return { bookings: list.map((b) => ({ ...b, co_bookers: [...b.co_bookers] })) };
      });
    },

    async cancel(ids: string[], reason = "", confirm: boolean = false): Promise<Rec> {
      const sure = confirm === true;
      const list = (Array.isArray(ids) ? ids : []).map(text).filter(Boolean);
      if (list.length === 0) throw new Error("Choose at least one booking to cancel.");
      return reply(() => {
        const targets = list.map(need);
        if (!sure) {
          return {
            status: "preview",
            cancelled: false,
            would_cancel: targets.map((b) => ({ ...b })),
            cancellation_fees: targets.map((b) => ({ id: b.booking_id, name: "0.00" })),
            next: "Nothing has been cancelled. Call again with confirm=true to cancel.",
          };
        }
        void reason;
        for (const t of targets) {
          credits += Number(t.fee) || 0;
          bookings = bookings.map((b) => (b === t ? { ...b, status: "Cancelled" } : b));
        }
        return { status: "cancelled", cancelled: true, verified: true, fbs_messages: [] };
      });
    },

    async edit(id: string, changes: BookingChanges, confirm: boolean = false): Promise<Rec> {
      const sure = confirm === true;
      return reply(() => {
        const current = need(text(id));
        const next: Partial<DemoBooking> = {
          start: changes.start ?? current.start,
          end: changes.end ?? current.end,
          purpose: changes.purpose === undefined ? current.purpose : text(changes.purpose),
          use_type: changes.useType ? (USE_TYPES.find((u) => u.id === changes.useType || u.name === changes.useType)?.name ?? current.use_type) : current.use_type,
        };
        if (next.start !== current.start || next.end !== current.end) checkTime(current.space_id, current.date, next.start!, next.end!, current);
        const hours = (slotsBetween(next.start!, next.end!).to - slotsBetween(next.start!, next.end!).from) / 2;
        next.fee = (hours * (roomById(current.space_id)?.rate ?? 1)).toFixed(2);
        if (!sure) return { status: "preview", current: record(current), proposed: record(current, next), edit_fees: { List: [] } };
        bookings = bookings.map((b) => (b === current ? { ...b, ...next } : b));
        return { status: "updated", message: "Updated in practice mode.", bookings: bookings.map((b) => ({ ...b })) };
      });
    },

    async tasks(search = "") {
      return reply(() => {
        const term = text(search).toLowerCase();
        const list = tasks.filter((t) => !term || JSON.stringify(t).toLowerCase().includes(term));
        return { tasks: list.map((t) => ({ ...t })) };
      });
    },

    async respondToTask(id: string, action: "confirm" | "reject", comments = "", confirm: boolean = false): Promise<Rec> {
      const sure = confirm === true;
      if (action !== "confirm" && action !== "reject") throw new Error("Choose to confirm or reject the request.");
      return reply(() => {
        const task = tasks.find((t) => t.ActivityID === text(id));
        if (!task) throw new Error(`Task ${text(id)} is not in your pending tasks.`);
        const request = { Comments: text(comments), MyTaskActionList: { List: [{ ActivityID: task.ActivityID, SpaceBookingID: task.AttachedObjectID, ReferenceNo: task.ReferenceNo }] } };
        if (!sure) return { status: "preview", action, task: { ...task }, request };
        tasks = tasks.filter((t) => t !== task);
        options.onEvent?.("answered");
        return {
          status: "submitted",
          fbs_response: { IsSuccess: true, Message: action === "confirm" ? "Accepted in practice mode. Nothing was sent." : "Declined in practice mode. Nothing was sent." },
          pending_tasks: tasks.map((t) => ({ ...t })),
        };
      });
    },
  };
  return service;
}

type DemoService = ReturnType<typeof createDemoService>;

/**
 * Anything the practice service does not have is an error, not a quiet nothing. The one the app calls is
 * always this object, so a method added to the real service later cannot slip through to a real request.
 */
function guarded(service: DemoService): DemoService {
  return new Proxy(service, {
    get(target, prop, receiver) {
      if (prop in target || typeof prop === "symbol" || prop === "then") return Reflect.get(target, prop, receiver);
      throw new Error(`"${String(prop)}" is not available in practice mode.`);
    },
  });
}

const eventListeners = new Set<(event: DemoEvent) => void>();

/** Calls `fn` when the person does something in the practice copy that the tour is waiting for. */
export function onDemoEvent(fn: (event: DemoEvent) => void): () => void {
  eventListeners.add(fn);
  return () => eventListeners.delete(fn);
}

let instance: DemoService | undefined;

/** The practice service for the current practice run. A new run starts from the made-up data again. */
export function demoService(): DemoService {
  return (instance ??= guarded(createDemoService({ onEvent: (event) => eventListeners.forEach((fn) => fn(event)) })));
}

export { demoService as createService };

/** The stretch of the first room the tour asks the person to drag across, in the current practice run. */
export const demoRun = (): DragRun => demoService().world.run;
