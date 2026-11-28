/** Typed client for the FBS service in src/service.ts, which runs in this page. */
import { FbsApiError, FbsClient, SessionError, type Priority } from "../../../src/client.js";
import { MIN_REQUEST_GAP_MS } from "../../../src/config.js";
import { createService, type BookingChanges, type ListStore } from "../../../src/service.js";
import type { VersionCache } from "../../../src/versions.js";

export type { Priority };
export { idList, idText } from "../../../src/ids.js";

export interface Option {
  id: string;
  name: string;
}

export interface SessionInfo {
  today: string;
  nowIndex: number;
  signedIn: boolean;
  username?: string;
  userType?: string;
  credits?: string;
  message?: string;
}

/** One of SMU's notices from the FBS dashboard. `body` is FBS's HTML: show it only through `lib/richText.tsx`. */
export interface Announcement {
  title: string;
  body: string;
}

export interface Filters {
  buildings: Option[];
  levels: Option[];
  facilityTypes: Option[];
  capacities: Option[];
  equipment: Option[];
}

/** One character per half hour from 00:00. See `CELL` for the codes. */
export interface RoomDay {
  id: string;
  name: string;
  cells: string;
  info: Record<string, string[]>;
}

export const CELL = { free: "f", booked: "b", pending: "p", unavailable: "u", closed: "c", none: "-" } as const;

export interface ScheduleReply {
  date: string;
  today: string;
  nowIndex: number;
  rooms: RoomDay[];
  fetchedAt: number;
}

export interface RoomDetails {
  name: string;
  building: string;
  type: string;
  capacity: string;
  description: string;
  term_hours: string[];
  non_term_hours: string[];
  charges: Option[];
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

export interface BookingLine {
  facility: string;
  date: string;
  start: string;
  end: string;
  purpose: string;
  use_type: string;
  fee: string;
  co_bookers: string[];
  needs_approval: boolean;
}

export interface BookingOptions {
  use_types: Option[];
  booking_usages: Option[];
  course_codes: Option[];
  events: Option[];
  academic_use_type: string;
  co_bookers_required: number;
  needs_approval: boolean;
}

/** What the server says about a booking: a dry run until `booked` is true. */
export interface BookingReply {
  status: "needs_input" | "preview" | "booked" | "submitted" | "rejected" | "unknown";
  booked: boolean;
  missing?: string[];
  would_book?: BookingLine[];
  options?: BookingOptions;
  errors?: string[];
  message?: string;
  note?: string;
  bookings?: { reference: string; state: string; facility: string; date: string; start: string; end: string; fee: string }[];
}

export interface MyBooking {
  booking_id: string;
  space_id: string;
  booking_for_id: string;
  reference: string;
  facility: string;
  date: string;
  start: string;
  end: string;
  status: string;
  purpose: string;
  use_type: string;
  fee: string;
  co_bookers: string[];
  /** Someone else's booking that you were added to as a co-booker. It does not use your daily limits. */
  co_booker: boolean;
  /** Who made the booking, as FBS names them ("TAN, ALEX"), when FBS says. */
  booked_by: string;
}

/** What the edit form chooses from, as FBS's own edit page loads it. */
export interface BookingEditChoices {
  room: string;
  /** The booking's use type ID now. */
  use_type: string;
  use_types: Option[];
}

export interface CoBooker {
  id: string;
  label: string;
  credits: string;
}

/** FBS task records are passed through as-is; only these keys are known for certain. */
export type Task = Record<string, unknown> & {
  ActivityID: string;
  AttachedObjectID?: string;
  ReferenceNo?: string;
  Status?: string;
};

export class ApiError extends Error {
  constructor(
    message: string,
    readonly code: "session" | "fbs" | "invalid" | "forbidden" | "not_found" | "internal" | "network",
    readonly status: number,
    /** A booking change was sent and no clear answer came back: FBS may have applied it, so it must not be offered again. */
    readonly writeSent = false,
  ) {
    super(message);
  }
}

const VERSIONS_KEY = "fbs.apiVersions";
const LISTS_KEY = "fbs.lists";

/** A request that never got an answer. Kept apart from bugs, which are also `TypeError`s. */
class NetworkError extends Error {}

const LAST_REQUEST_KEY = "fbs.lastRequestAt";

/** Several FBS tabs share one queue, so together they still send one request at a time. */
async function oneAtATime<T>(send: () => Promise<T>): Promise<T> {
  if (!navigator.locks) return send();
  return navigator.locks.request("fbs-requests", async () => {
    try {
      const wait = Number(localStorage.getItem(LAST_REQUEST_KEY)) + MIN_REQUEST_GAP_MS - Date.now();
      if (wait > 0 && wait <= MIN_REQUEST_GAP_MS) await new Promise((r) => setTimeout(r, wait));
    } catch {
      // storage is blocked; this tab still paces its own requests
    }
    try {
      return await send();
    } finally {
      try {
        localStorage.setItem(LAST_REQUEST_KEY, String(Date.now()));
      } catch {
        // see above
      }
    }
  });
}

/** Where FBS's own page keeps its client variables. The board's frame shares the page's storage. */
const FBS_VARS = "$OS_Users$FBSMobile_UI$ClientVars$";

/** The sign-in FBS's own page saved, read only when FBS no longer names the account (see `savedSignIn`). */
function savedSignIn() {
  try {
    const clientToken = localStorage.getItem(FBS_VARS + "ClientToken");
    if (!clientToken) return undefined;
    return {
      clientToken,
      userType: localStorage.getItem(FBS_VARS + "UserType") ?? "",
      allowedMenus: localStorage.getItem(FBS_VARS + "AllowedMenus") ?? "",
      // What FBS's own page sends as Username with every request.
      username: localStorage.getItem(FBS_VARS + "Username") ?? "",
    };
  } catch {
    return undefined;
  }
}

export const client = new FbsClient({
  cookies: () => document.cookie,
  savedSignIn,
  gate: oneAtATime,
  fetch: async (input, init) => {
    try {
      return await fetch(input, init);
    } catch (err) {
      const slow = err instanceof DOMException && err.name === "TimeoutError";
      throw new NetworkError(
        slow ? "FBS took too long to answer. Check your connection, then try again." : "Cannot reach FBS. Check that you are on the SMU network, then try again.",
      );
    }
  },
  versionStore: {
    load() {
      try {
        return JSON.parse(localStorage.getItem(VERSIONS_KEY) ?? "null") as VersionCache | undefined;
      } catch {
        return undefined;
      }
    },
    save(cache) {
      try {
        localStorage.setItem(VERSIONS_KEY, JSON.stringify(cache));
      } catch {
        // the cache is only an optimisation
      }
    },
  },
});

/** The room lists and filter lists, kept so a reload does not fetch them again. */
const listStore: ListStore = {
  load() {
    try {
      return JSON.parse(localStorage.getItem(LISTS_KEY) ?? "null") ?? undefined;
    } catch {
      return undefined;
    }
  },
  save(lists) {
    try {
      localStorage.setItem(LISTS_KEY, JSON.stringify(lists));
    } catch {
      // the cache is only an optimisation
    }
  },
};

const service = createService(client, listStore);

function toApiError(err: unknown): ApiError {
  if (err instanceof DOMException && err.name === "AbortError") throw err;
  if (err instanceof ApiError) return err;
  if (err instanceof SessionError) return new ApiError(err.message, "session", 401, err.writeSent);
  if (err instanceof FbsApiError) return new ApiError(err.message, "fbs", 502, err.writeSent);
  if (err instanceof NetworkError) return new ApiError(err.message, "network", 0);
  if (err instanceof Error && err.constructor === Error) return new ApiError(err.message, "invalid", 400);
  console.error(err);
  return new ApiError("Something went wrong in FBS Remix.", "internal", 500);
}

async function run<T>(fn: () => Promise<unknown>): Promise<T> {
  try {
    return (await fn()) as T;
  } catch (err) {
    throw toApiError(err);
  }
}

export interface RoomQuery {
  date: string;
  /** One building ID, or several separated by commas. */
  building?: string;
  level?: string;
  /** One facility type ID, or several separated by commas. */
  type?: string;
  capacity?: string;
  equipment?: string;
}

export const api = {
  session: (refresh = false) => run<SessionInfo>(() => service.session(refresh)),
  filters: (building = "", priority?: Priority) => run<Filters>(() => service.filters(building, priority)),
  rooms: (q: RoomQuery, opts?: { priority?: Priority; onProgress?: (done: number, total: number) => void; fresh?: boolean }) =>
    run<{ rooms: Option[] }>(() => service.rooms({ ...q, ...opts })),
  /** What was kept from earlier visits, fresh or not. Sends nothing. */
  remembered: {
    rooms: (q: RoomQuery): { rooms: Option[]; at: number } | undefined => service.remembered.rooms(q),
    filters: (building = ""): { filters: Filters; at: number } | undefined => service.remembered.filters(building),
  },
  announcements: () => run<{ announcements: Announcement[] }>(() => service.announcements()),
  roomDetails: (id: string, signal?: AbortSignal) => run<RoomDetails>(() => service.roomDetails(id, signal)),
  schedule: (date: string, ids: string[], fresh = false, priority?: Priority | (() => Priority), signal?: AbortSignal) =>
    run<ScheduleReply>(() => service.schedule(date, ids, fresh, priority, signal)),
  bookingRoom: (bookingId: string, priority?: Priority) => run<string>(() => service.bookingRoom(bookingId, priority)),
  bookingEditChoices: (bookingId: string, priority?: Priority) =>
    run<BookingEditChoices>(() => service.bookingEditChoices(bookingId, priority)),
  bookingCoBookers: (bookingId: string, priority?: Priority) => run<string[]>(() => service.bookingCoBookers(bookingId, priority)),
  coBookers: (q: { spaceId: string; date: string; start: string; end: string; search: string; useType?: string }) =>
    run<{ required: number; matches: CoBooker[] }>(() => service.coBookers(q)),
  /** Dry run unless `confirm` is true. */
  book: (draft: BookingDraft, confirm = false) => run<BookingReply>(() => service.book(draft, confirm)),
  bookings: (search = "") => run<{ bookings: MyBooking[] }>(() => service.bookings(search)),
  cancel: (ids: string[], reason: string, confirm = false) => run<Record<string, unknown>>(() => service.cancel(ids, reason, confirm)),
  edit: (id: string, changes: Record<string, unknown>, confirm = false) =>
    run<Record<string, unknown>>(() => service.edit(id, changes as BookingChanges, confirm)),
  tasks: (search = "") => run<{ tasks: Task[] }>(() => service.tasks(search)),
  respondToTask: (id: string, action: "confirm" | "reject", comments = "", confirm = false) =>
    run<Record<string, unknown>>(() => service.respondToTask(id, action, comments, confirm)),
};

/** Query keys for @tanstack/react-query, in one place so a change can refresh everything that shows it. */
export const keys = {
  session: ["session"] as const,
  filters: (building = "") => ["filters", building] as const,
  /** Which rooms match does not depend on the day, so the date is left out and one list serves every day. */
  rooms: (q: RoomQuery) =>
    ["rooms", { building: q.building || undefined, level: q.level || undefined, type: q.type || undefined, capacity: q.capacity || undefined, equipment: q.equipment || undefined }] as const,
  roomDetails: (id: string) => ["room", id] as const,
  /** Every schedule query starts with "schedule", so `invalidateQueries({ queryKey: ["schedule"] })` refreshes all of them. */
  schedule: (date: string, ids: string[]) => ["schedule", date, ids.join(",")] as const,
  /** One room on one day for its week view. Kept apart from the board's loads, so they never stand in for each other. */
  weekDay: (id: string, date: string) => ["schedule", "week", id, date] as const,
  /** The day of a booking's room, for moving it. Starts with "schedule" so it refreshes with the rest. */
  bookingDay: (bookingId: string, date: string) => ["schedule", "booking", bookingId, date] as const,
  bookingEditChoices: (bookingId: string) => ["bookings", "edit-choices", bookingId] as const,
  bookings: (search = "") => ["bookings", search] as const,
  /** Starts with "bookings" so it refreshes with them after any change. */
  bookingCoBookers: (bookingId: string) => ["bookings", "co-bookers", bookingId] as const,
  /** The dry run of a cancel: the bookings as FBS has them and each one's fee. Not under "bookings", so the refresh
   * after the cancel does not run it again on bookings that are gone. */
  cancelPreview: (ids: string[]) => ["cancel-preview", ids.join(",")] as const,
  tasks: (search = "") => ["tasks", search] as const,
  announcements: ["announcements"] as const,
};
