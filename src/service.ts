import { KeptCache, TtlCache } from "./cache.js";
import { type FbsClient, type Priority, SessionError } from "./client.js";
import {
  type Announcement,
  bookingOptions,
  type Filters,
  buildBookingRecords,
  cancelBookings,
  createBooking,
  editBooking,
  getAnnouncements,
  getBookingCoBookers,
  getBookingEditChoices,
  getBookingRoom,
  getCredits,
  getFacilityDetails,
  getFilters,
  getSchedule,
  listMyBookings,
  listTasks,
  prepareBooking,
  respondToTask,
  searchCoBookers,
  searchFacilities,
} from "./fbs.js";
import { assertDate, type RoomSchedule, timeToIndex, todaySgt } from "./grid.js";
import { searchParts } from "./ids.js";

const SCHEDULE_TTL_MS = 45_000;
/** A saved room list or filter list counts as current for this long, and is kept for `LISTS_KEEP_MS`. */
const ROOMS_TTL_MS = 24 * 3600_000;
const LISTS_KEEP_MS = 30 * 24 * 3600_000;
const MAX_SAVED_LISTS = 12;
/** One room list is kept per building and facility type pair, so a search over several of each keeps several. */
const MAX_SAVED_ROOM_LISTS = 40;
const DETAILS_TTL_MS = 24 * 3600_000;
const MAX_ROOMS_PER_CALL = 10;
/** SMU changes its notices a few times a term, so one read in half an hour is plenty. */
const ANNOUNCEMENTS_TTL_MS = 30 * 60_000;

type Rec = Record<string, unknown>;

export interface RoomQuery {
  date?: string;
  /** One building ID, or several separated by commas. */
  building?: string;
  level?: string;
  /** One facility type ID, or several separated by commas. */
  type?: string;
  capacity?: string;
  equipment?: string;
  fresh?: boolean;
  priority?: Priority;
  /** Called while a search takes more than one request, with the parts done and the parts in all. */
  onProgress?: (done: number, total: number) => void;
}

type Room = { id: string; name: string };

/** The room lists and filter lists kept between page loads, with the user they were fetched for. */
export interface SavedLists {
  user: string;
  rooms: Record<string, { value: Room[]; at: number }>;
  filters: Record<string, { value: Filters; at: number }>;
}

export interface ListStore {
  load(): SavedLists | undefined;
  save(lists: SavedLists): void;
}

const isOptions = (v: unknown): v is Room[] =>
  Array.isArray(v) && v.every((o) => typeof o?.id === "string" && typeof o?.name === "string");
const isFilters = (v: any): v is Filters =>
  ["buildings", "levels", "facilityTypes", "capacities", "equipment"].every((k) => isOptions(v?.[k]));

/** What the store gave back, with anything that is not a list dropped. The saved lists are only an optimisation. */
function savedLists(store?: ListStore): SavedLists {
  const lists: SavedLists = { user: "", rooms: {}, filters: {} };
  try {
    const raw = store?.load() as any;
    if (typeof raw?.user !== "string") return lists;
    lists.user = raw.user;
    for (const [key, hit] of Object.entries<any>(raw.rooms ?? {})) {
      if (typeof hit?.at === "number" && isOptions(hit.value)) lists.rooms[key] = { value: hit.value, at: hit.at };
    }
    for (const [key, hit] of Object.entries<any>(raw.filters ?? {})) {
      if (typeof hit?.at === "number" && isFilters(hit.value)) lists.filters[key] = { value: hit.value, at: hit.at };
    }
  } catch {
    // keep what was read so far
  }
  return lists;
}

/**
 * The key of one part's room list (see `searchParts`): which rooms match does not depend on the day, so one
 * search serves every date.
 */
const roomKey = (q: RoomQuery) =>
  JSON.stringify({
    building: q.building || undefined,
    level: q.level || undefined,
    facilityType: q.type || undefined,
    capacity: q.capacity || undefined,
    equipment: q.equipment || undefined,
  });

/** Room lists joined in order, each room once. */
function joinRooms(lists: Room[][]): Room[] {
  const rooms = new Map<string, Room>();
  for (const list of lists) for (const room of list) if (!rooms.has(room.id)) rooms.set(room.id, room);
  return [...rooms.values()];
}

export interface BookingDraft {
  spaceId: string;
  date: string;
  start: string;
  end: string;
  purpose?: string;
  useType?: string;
  bookingUsage?: string;
  courseCode?: string;
  event?: string;
  coBookers?: string[];
  sendCalendarInvite?: boolean;
}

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

const nowIndexSgt = (now = new Date()): number => {
  const sgt = new Date(now.getTime() + 8 * 3600_000);
  return sgt.getUTCHours() * 2 + (sgt.getUTCMinutes() >= 30 ? 1 : 0);
};

const CODES = { free: "f", booked: "b", pending: "p", unavailable: "u", closed: "c" } as const;

/**
 * One room's day in a compact form: `cells` has one character per half hour
 * from 00:00 ("-" where FBS sent no cell), and `info` keeps FBS's notes by slot index.
 */
const publicRoom = (room: RoomSchedule) => {
  const cells = Array<string>(48).fill("-");
  const info: Record<number, string[]> = {};
  for (const slot of room.slots) {
    cells[slot.index] = CODES[slot.status];
    if (slot.message.length) info[slot.index] = slot.message;
  }
  return { id: room.spaceId, name: room.spaceName, cells: cells.join(""), info };
};
type PublicRoom = ReturnType<typeof publicRoom>;

const text = (value: unknown) => (typeof value === "string" ? value.trim() : "");
const trimmed = (value: unknown) => text(value) || undefined;

function need(value: unknown, label: string): string {
  const found = text(value);
  if (!found) throw new Error(`${label} is missing.`);
  return found;
}

function time(value: unknown, label: string): string {
  const found = text(value);
  if (!/^\d{1,2}:\d{2}$/.test(found)) throw new Error(`${label} must look like HH:MM.`);
  timeToIndex(found);
  return found;
}

/** A blank name would match anyone FBS suggests, so it is refused rather than dropped. */
function people(value: unknown): string[] | undefined {
  if (value === undefined) return undefined;
  if (!Array.isArray(value)) throw new Error("Co-bookers must be a list.");
  const names = value.map(text);
  if (names.some((name) => !name)) throw new Error("A co-booker is blank.");
  return names;
}

/**
 * Everything the board asks of FBS, with the caching and the dry-run rule in one place.
 * Every booking change is a dry run unless `confirm` is exactly `true`.
 */
export function createService(client: FbsClient, store?: ListStore) {
  const schedules = new TtlCache<PublicRoom>(SCHEDULE_TTL_MS);
  const details = new TtlCache<Rec>(DETAILS_TTL_MS);
  /** Which room each booking is in. A booking never changes room, so these keep. */
  const bookingRooms = new TtlCache<string>(DETAILS_TTL_MS);
  const notices = new TtlCache<Announcement[]>(ANNOUNCEMENTS_TTL_MS);
  const savedFilters = new KeptCache<Filters>(ROOMS_TTL_MS, LISTS_KEEP_MS, MAX_SAVED_LISTS);
  const initial = savedLists(store);
  // A search over many buildings and types may have saved more than the usual number of lists.
  const savedRooms = new KeptCache<Room[]>(ROOMS_TTL_MS, LISTS_KEEP_MS, Math.max(MAX_SAVED_ROOM_LISTS, Object.keys(initial.rooms).length));
  let user = initial.user;
  for (const [key, hit] of Object.entries(initial.rooms)) savedRooms.set(key, hit.value, hit.at);
  for (const [key, hit] of Object.entries(initial.filters)) savedFilters.set(key, hit.value, hit.at);

  const persist = () => {
    try {
      store?.save({ user, rooms: savedRooms.toJSON(), filters: savedFilters.toJSON() });
    } catch {
      // the saved lists are only an optimisation
    }
  };
  /** Saved lists belong to one person. Once a different one is signed in they are dropped. */
  const checkUser = () => {
    const now = client.username;
    if (!now || now === user) return;
    if (user) {
      savedRooms.clear();
      savedFilters.clear();
    }
    user = now;
    persist();
  };
  /** Hands searches the dropdown lists that are still current, and keeps the ones they fetch. */
  const withFilters = async <T>(fn: (known: Map<string, Filters>) => Promise<T>): Promise<T> => {
    await client.identity();
    checkUser();
    const known = savedFilters.freshEntries();
    try {
      return await fn(known);
    } finally {
      checkUser();
      let added = false;
      for (const [key, value] of known) {
        if (savedFilters.get(key)) continue;
        savedFilters.set(key, value);
        added = true;
      }
      if (added) persist();
    }
  };
  const read = <T>(fn: () => Promise<T>, priority: Priority | (() => Priority) = "normal", yields = false) =>
    client.withSession(fn, false, { priority, yields });
  /**
   * A confirmed change can move slots on any day, so every cached schedule is dropped,
   * also when the write failed part-way and FBS may have applied it anyway.
   */
  const write = async <T>(fn: () => Promise<T>, confirm: boolean): Promise<T> => {
    try {
      return await client.withSession(fn, confirm, { priority: "user" });
    } finally {
      if (confirm) schedules.clear();
    }
  };

  /** Returns cached schedules where fresh enough and asks FBS only for the rest. */
  async function loadSchedules(ids: string[], day: string, fresh: boolean, priority: Priority | (() => Priority), signal?: AbortSignal) {
    const found = new Map<string, { value: PublicRoom; at: number }>();
    if (!fresh) {
      for (const id of ids) {
        const hit = schedules.get(`${day}|${id}`);
        if (hit) found.set(id, hit);
      }
    }
    const missing = ids.filter((id) => !found.has(id));
    if (missing.length > 0) {
      const rooms = await read(() => {
        signal?.throwIfAborted();
        return getSchedule(client, missing, day);
      }, priority);
      for (const room of rooms) {
        const value = publicRoom(room);
        schedules.set(`${day}|${value.id}`, value);
        found.set(value.id, { value, at: Date.now() });
      }
    }
    const listed = ids.flatMap((id) => (found.has(id) ? [found.get(id)!] : []));
    return {
      rooms: listed.map((h) => h.value),
      fetchedAt: listed.length ? Math.min(...listed.map((h) => h.at)) : Date.now(),
    };
  }

  return {
    async session(refresh = false) {
      if (refresh) client.resumeSession();
      const base = { today: todaySgt(), nowIndex: nowIndexSgt() };
      try {
        const status = await read(async () => {
          const id = await client.verifyIdentity(refresh);
          let credits = "";
          // FBS's menu has no Credit Ledger for staff, and nothing here uses a staff balance, so it is not asked for.
          if (id.userType !== "Staff") {
            try {
              credits = await getCredits(client);
            } catch (err) {
              if (err instanceof SessionError) throw err;
            }
          }
          return { signedIn: true, username: id.username, userType: id.userType, credits };
        });
        checkUser();
        return { ...base, ...status };
      } catch (err) {
        if (err instanceof SessionError) return { ...base, signedIn: false, message: err.message };
        throw err;
      }
    },

    filters(building = "", priority: Priority = "normal"): Promise<Filters> {
      checkUser();
      const hit = savedFilters.get(building);
      if (hit) return Promise.resolve(hit.value);
      return read(
        () =>
          withFilters(async (known) => {
            if (!known.has(building)) known.set(building, await getFilters(client, building));
            return known.get(building)!;
          }),
        priority,
        true,
      );
    },

    /**
     * The rooms that match, in FBS's order. Several buildings or facility types are searched one pair at a time
     * (see `searchParts`), each pair's list is kept on its own, and the lists are joined in the order chosen.
     */
    async rooms(q: RoomQuery) {
      const date = assertDate(q.date ?? todaySgt());
      checkUser();
      const parts = searchParts(q);
      // Every part of this search is kept, however many there are.
      savedRooms.fit(parts.length);
      const collect = async () => {
        const lists = parts.map((part) => (q.fresh === true ? undefined : savedRooms.get(roomKey(part))?.value));
        const missing = parts.flatMap((part, i) => (lists[i] ? [] : [i]));
        // One part reports how its own search is split. Several count one each until a part is split, which
        // then counts as many as its split searches, so the count keeps moving through a long part.
        const several = missing.length > 1;
        let done = 0;
        let total = missing.length;
        if (several) q.onProgress?.(0, total);
        for (const i of missing) {
          const part = parts[i]!;
          const input = {
            date,
            building: part.building || undefined,
            level: part.level || undefined,
            facilityType: part.type || undefined,
            capacity: part.capacity || undefined,
            equipment: part.equipment || undefined,
          };
          let counted = 1;
          const progress = several
            ? (inner: number, of: number) => {
                if (of > counted) {
                  total += of - counted;
                  counted = of;
                }
                q.onProgress?.(done + inner, total);
              }
            : q.onProgress;
          // Each part waits its turn on its own, so something more urgent can go between them.
          const list = await read(
            () => withFilters((known) => searchFacilities(client, input, known, progress)),
            q.priority ?? "normal",
            true,
          );
          savedRooms.set(roomKey(part), list);
          persist();
          lists[i] = list;
          done += counted;
          if (several) q.onProgress?.(done, total);
        }
        return lists as Room[][];
      };
      const owner = user;
      let lists = await collect();
      // Someone else signed in part way through, so the lists found before that were theirs: ask again.
      if (user !== owner) lists = await collect();
      return { rooms: joinRooms(lists) };
    },

    /** What is kept from earlier, fresh or not, without sending anything. */
    remembered: {
      /** Only when every part's list is kept; `at` is when the oldest of them was fetched. */
      rooms(q: RoomQuery): { rooms: Room[]; at: number } | undefined {
        checkUser();
        const hits = searchParts(q).map((part) => savedRooms.kept(roomKey(part)));
        if (hits.some((hit) => !hit)) return undefined;
        const kept = hits as { value: Room[]; at: number }[];
        return { rooms: joinRooms(kept.map((hit) => hit.value)), at: Math.min(...kept.map((hit) => hit.at)) };
      },
      filters(building = ""): { filters: Filters; at: number } | undefined {
        checkUser();
        const hit = savedFilters.kept(building);
        return hit && { filters: hit.value, at: hit.at };
      },
    },

    /** SMU's notices from the FBS dashboard. Nobody is waiting on them, so they go after everything else. */
    async announcements(): Promise<{ announcements: Announcement[] }> {
      // The same for every account, so one copy serves whoever is signed in.
      const hit = notices.get("all");
      if (hit) return { announcements: hit.value };
      const value = await read(() => getAnnouncements(client), "idle");
      notices.set("all", value);
      return { announcements: value };
    },

    async roomDetails(id: string, signal?: AbortSignal): Promise<Rec> {
      const hit = details.get(id);
      if (hit) return hit.value;
      const value = await read(() => {
        signal?.throwIfAborted();
        return getFacilityDetails(client, id);
      }, "user");
      details.set(id, value);
      return value;
    },

    /** The room a booking is in, for when its My Bookings row came without one. */
    async bookingRoom(bookingId: string, priority: Priority = "visible"): Promise<string> {
      const id = need(bookingId, "Booking");
      const hit = bookingRooms.get(id);
      if (hit) return hit.value;
      const value = await read(() => getBookingRoom(client, id), priority);
      bookingRooms.set(id, value);
      return value;
    },

    /**
     * The room and use types for editing one of your bookings. Not cached: an edit can change them. The room is
     * kept for `bookingRoom`, so the edit form does not read the same record twice.
     */
    async bookingEditChoices(bookingId: string, priority: Priority = "visible") {
      const id = need(bookingId, "Booking");
      const value = await read(() => getBookingEditChoices(client, id), priority);
      if (value.room) bookingRooms.set(id, value.room);
      return value;
    },

    /**
     * Who a booking's co-bookers are, for one of your own bookings in My bookings. Not cached here: an edit can
     * change them, and the board's query is refreshed with the bookings.
     */
    async bookingCoBookers(bookingId: string, priority: Priority = "bulk"): Promise<string[]> {
      const id = need(bookingId, "Booking");
      return read(() => getBookingCoBookers(client, id), priority);
    },

    async schedule(date: string, roomIds: string[], fresh = false, priority: Priority | (() => Priority) = "normal", signal?: AbortSignal) {
      const day = assertDate(date);
      const ids = [...new Set((Array.isArray(roomIds) ? roomIds : []).map(text).filter(Boolean))];
      if (ids.length === 0 || ids.length > MAX_ROOMS_PER_CALL) {
        throw new Error(`Give between 1 and ${MAX_ROOMS_PER_CALL} room ids.`);
      }
      const result = await loadSchedules(ids, day, fresh === true, priority, signal);
      return { date: day, today: todaySgt(), nowIndex: nowIndexSgt(), ...result };
    },

    async coBookers(q: { spaceId: string; date: string; start: string; end: string; search?: string; useType?: string }) {
      const spaceId = need(q.spaceId, "Room");
      const date = assertDate(q.date);
      const startTime = time(q.start, "Start time");
      const endTime = time(q.end, "End time");
      // FBS finds the search as one piece of text, so "alex tan" misses "TAN DEE ALEX". Several words are
      // searched by the longest alone, and only people whose name or email holds every word are kept. Words are split
      // on commas too, as FBS writes names ("TAN EE, ALEX"). FBS's page asks for no limit and pages the reply
      // itself, so the one word brings back everyone it matches. A word under 2 letters ("a," or "a b") would bring
      // back nearly everyone, so then the text is sent as typed.
      const typed = text(q.search);
      const parts = typed.split(/[\s,]+/).filter(Boolean);
      const words = parts.map((w) => w.toLowerCase());
      const longest = words.length > 1 ? words.reduce((a, b) => (b.length > a.length ? b : a)) : (parts[0] ?? typed);
      const sent = longest.length >= 2 ? longest : typed;
      return read(async () => {
        const prepared = await prepareBooking(client, { date, spaceId, startTime, endTime });
        const record = buildBookingRecords(prepared, { useType: trimmed(q.useType) })[0]!;
        const found = (
          await searchCoBookers(
            client,
            String(record["UseTypeName"]),
            sent,
            String(record["StartDateTimeText"]),
            String(record["EndDateTimeText"]),
          )
        ).filter((p) => words.length < 2 || words.every((w) => String(p["NameandEmail"] ?? "").toLowerCase().includes(w)));
        return {
          required: bookingOptions(prepared).co_bookers_required,
          matches: found.map((p) => ({
            id: String(p["UserID"] ?? ""),
            label: String(p["NameandEmail"] ?? ""),
            credits: String(p["BookingCredits"] ?? ""),
          })),
        };
      }, "user");
    },

    async book(b: BookingDraft, confirm: boolean = false): Promise<Rec> {
      const sure = confirm === true;
      const input = {
        date: assertDate(b.date),
        spaceId: need(b.spaceId, "Room"),
        startTime: time(b.start, "Start time"),
        endTime: time(b.end, "End time"),
        purpose: trimmed(b.purpose),
        useType: trimmed(b.useType),
        bookingUsage: trimmed(b.bookingUsage),
        courseCode: trimmed(b.courseCode),
        event: trimmed(b.event),
        coBookers: people(b.coBookers),
        sendCalendarInvite: b.sendCalendarInvite,
        confirm: sure,
      };
      return write(() => createBooking(client, input), sure);
    },

    async bookings(search = "") {
      return { bookings: await read(() => listMyBookings(client, search)) };
    },

    async cancel(ids: string[], reason = "", confirm: boolean = false): Promise<Rec> {
      const sure = confirm === true;
      const list = (Array.isArray(ids) ? ids : []).map(text).filter(Boolean);
      if (list.length === 0) throw new Error("Choose at least one booking to cancel.");
      return write(() => cancelBookings(client, list, text(reason), sure), sure);
    },

    async edit(id: string, b: BookingChanges, confirm: boolean = false): Promise<Rec> {
      const sure = confirm === true;
      const input = {
        bookingId: need(id, "Booking"),
        purpose: b.purpose === undefined ? undefined : text(b.purpose),
        useType: trimmed(b.useType),
        bookingUsage: trimmed(b.bookingUsage),
        courseCode: trimmed(b.courseCode),
        event: trimmed(b.event),
        coBookers: people(b.coBookers),
        sendCalendarInvite: b.sendCalendarInvite,
        startTime: b.start === undefined ? undefined : time(b.start, "Start time"),
        endTime: b.end === undefined ? undefined : time(b.end, "End time"),
        reasonForEditing: b.reason === undefined ? undefined : text(b.reason),
        confirm: sure,
      };
      return write(() => editBooking(client, input), sure);
    },

    async tasks(search = "") {
      return { tasks: await read(() => listTasks(client, search)) };
    },

    async respondToTask(id: string, action: "confirm" | "reject", comments = "", confirm: boolean = false): Promise<Rec> {
      const sure = confirm === true;
      if (action !== "confirm" && action !== "reject") throw new Error("Choose to confirm or reject the request.");
      const taskId = need(id, "Request");
      return write(() => respondToTask(client, taskId, action, text(comments), sure), sure);
    },
  };
}

export type Service = ReturnType<typeof createService>;
