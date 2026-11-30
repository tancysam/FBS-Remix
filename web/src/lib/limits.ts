import { isStaff } from "./account";
import type { MyBooking, SessionInfo } from "./api";
import { durationLabel, timeToIndex } from "./time";

/**
 * How much a student may book of one room type on one day. FBS never sends these: they were found in
 * Nov 2026 by sending its read-only credit check on blocks longer than the limit, which it refuses with
 * "not allowed to book more than [N bookings or] H hours in a day for Selected Facility".
 * "Selected Facility" is the room type: with 2 h booked in one meeting pod, FBS refused a second pod
 * but allowed a phone booth. So bookings add up across every room of a type, and each type has its own
 * allowance. `bookings` is the most bookings a day, where FBS has said one.
 *
 * Classrooms and seminar rooms allow 4 h a day each. That comes from SMU, not from the credit check:
 * the check let a whole day (14.5 h) through in both, so FBS does not refuse a longer one at that step.
 *
 * A booking does not say its room type, and FBS's room details do not reliably either, so the type is
 * read from the room's name. Every one of the 392 rooms FBS listed in Nov 2026 is named this way
 * ("LKCSB GSR 2-1", "KGC-4.04-PR", "SCIS1 Meeting Pod 3-2"...). The project rooms on level 5 of
 * Li Ka Shing Library are an FBS type of their own, so they keep their own allowance.
 */
export const LIMITED_TYPES: { key: string; label: string; short: string; slots: number; bookings?: number; name: RegExp; fbsType: string }[] = [
  { key: "study", label: "Group study rooms", short: "Study rooms", slots: 8, name: /\bgsr\b|group study/i, fbsType: "Group Study Room" },
  { key: "project5", label: "Project rooms, Li Ka Shing level 5", short: "Level 5 project rooms", slots: 6, name: /project room 5-/i, fbsType: "Project Room (Level 5)" },
  { key: "project", label: "Project rooms", short: "Project rooms", slots: 6, name: /project room|-pr$/i, fbsType: "Project Room" },
  { key: "classroom", label: "Classrooms", short: "Classrooms", slots: 8, name: /classroom/i, fbsType: "Classroom" },
  { key: "seminar", label: "Seminar rooms", short: "Seminar rooms", slots: 8, name: /seminar room/i, fbsType: "Seminar Room" },
  { key: "chatterbox", label: "Chatterboxes", short: "Chatterboxes", slots: 4, name: /chatterbox/i, fbsType: "Chatterbox" },
  { key: "pod", label: "Meeting pods", short: "Pods", slots: 4, bookings: 1, name: /meeting pod/i, fbsType: "Meeting Pod" },
  { key: "phone", label: "Phone booths", short: "Phone booths", slots: 4, name: /phone booth/i, fbsType: "Phone Booth" },
  { key: "booth", label: "Study booths", short: "Study booths", slots: 4, name: /study booth/i, fbsType: "Study Booth" },
  { key: "smuc", label: "SMUC jamming room and meeting lounge", short: "SMUC", slots: 4, name: /jamming room|meeting lounge/i, fbsType: "SMUC Facilities" },
];

/** The room type of a room, from its name, or `undefined` when it is not a type with a known limit. */
export function roomType(name: string): (typeof LIMITED_TYPES)[number] | undefined {
  return LIMITED_TYPES.find((t) => t.name.test(name.trim()));
}

/** Only your own live bookings use your allowance: not cancelled ones, and not someone else's you co-booked. */
const counts = (b: MyBooking) => !b.co_booker && !/cancel|withdraw|reject/i.test(b.status) && b.start !== "" && b.end !== "";

export interface RoomDay {
  roomId: string;
  room: string;
  date: string;
  /** Half hours you have booked in the room that day. */
  booked: number;
  /** How many bookings that makes. */
  count: number;
  /** Some of it is still waiting, for co-bookers or approval. */
  pending: boolean;
}

/** Your bookings from `today` on, added up by room and day, soonest first. */
export function bookedByRoomDay(bookings: MyBooking[], today: string): RoomDay[] {
  const out = new Map<string, RoomDay>();
  for (const b of bookings) {
    if (b.date < today || !counts(b)) continue;
    const key = `${b.date}|${b.space_id || b.facility}`;
    const day = out.get(key) ?? { roomId: b.space_id, room: b.facility, date: b.date, booked: 0, count: 0, pending: false };
    day.booked += Math.max(0, timeToIndex(b.end) - timeToIndex(b.start));
    day.count += 1;
    if (/pending|await/i.test(b.status)) day.pending = true;
    out.set(key, day);
  }
  return [...out.values()].sort((a, b) => a.date.localeCompare(b.date) || a.room.localeCompare(b.room, undefined, { numeric: true }));
}

export interface TypeDay {
  key: string;
  label: string;
  short: string;
  slots: number;
  bookings?: number;
  /** The rooms of this type you have booked that day. They share the type's allowance. */
  rooms: RoomDay[];
  /** Half hours booked across them. */
  used: number;
  /** Bookings across them. */
  count: number;
}

/** Whether a type's allowance for the day is used up, in hours or in bookings. */
export const reached = (t: Pick<TypeDay, "slots" | "bookings" | "used" | "count">) =>
  t.used >= t.slots || (t.bookings !== undefined && t.count >= t.bookings);

export interface DayLimits {
  /** Every limited type, the ones you have booked first. */
  types: TypeDay[];
  /** Booked rooms whose type is not known. */
  unknown: RoomDay[];
}

/** Sorts one day's bookings into the room types. */
export function limitsOn(days: RoomDay[], date: string): DayLimits {
  const types: TypeDay[] = LIMITED_TYPES.map((t) => ({ key: t.key, label: t.label, short: t.short, slots: t.slots, bookings: t.bookings, rooms: [], used: 0, count: 0 }));
  const unknown: RoomDay[] = [];
  for (const day of days) {
    if (day.date !== date) continue;
    const type = roomType(day.room);
    if (!type) unknown.push(day);
    else {
      const t = types.find((x) => x.key === type.key)!;
      t.rooms.push(day);
      t.used += day.booked;
      t.count += day.count;
    }
  }
  const booked = types.filter((t) => t.rooms.length > 0);
  return { types: [...booked, ...types.filter((t) => t.rooms.length === 0)], unknown };
}

/** Whether any room type's allowance is used up that day. */
export const anyReached = (day: DayLimits) => day.types.some(reached);

/** What you have booked that day in rooms of the same type as `roomName`, for the booking panel. */
export function typeUsage(bookings: MyBooking[], roomName: string, date: string) {
  const type = roomType(roomName);
  if (!type) return { type, slots: 0, count: 0 };
  const day = limitsOn(bookedByRoomDay(bookings, date), date).types.find((t) => t.key === type.key)!;
  return { type, slots: day.used, count: day.count };
}

/** Half hours still available for a new booking of this room type on this date. */
export function remainingSlots(bookings: MyBooking[], room: string, date: string): number {
  const { type, slots, count } = typeUsage(bookings, room, date);
  if (!type) return Infinity;
  if (type.bookings !== undefined && count >= type.bookings) return 0;
  return Math.max(0, type.slots - slots);
}

/** `remainingSlots` for the account signed in. Staff have no allowance to run out of: FBS skips this check for them. */
export function slotsLeft(account: Pick<SessionInfo, "userType"> | undefined, bookings: MyBooking[], room: string, date: string): number {
  return isStaff(account) ? Infinity : remainingSlots(bookings, room, date);
}

/** Keep the fixed end of a selection while extending either way across a free run. */
export function allowedRun(run: { from: number; to: number }, anchor: number, slots: number) {
  if (slots < 1) return undefined;
  return { from: Math.max(run.from, anchor - slots + 1), to: Math.min(run.to, anchor + slots) };
}

/** How each type is named in the list of untouched types. Both project room types read "project rooms". */
const LISTED: Record<string, string> = {
  study: "group study rooms",
  project5: "project rooms",
  project: "project rooms",
  classroom: "classrooms",
  seminar: "seminar rooms",
  chatterbox: "chatterboxes",
  pod: "meeting pods",
  phone: "phone booths",
  booth: "study booths",
  smuc: "SMUC rooms",
};

/**
 * The room types with nothing booked that day, one line per number of hours, most first:
 * "4 h  Group study rooms", "2 h  Chatterboxes, meeting pods, phone booths, study booths, SMUC rooms".
 * Only hours are shown, as for every type; a type's limit on bookings shows once it is reached.
 */
export function untouched(day: DayLimits): { hours: string; names: string }[] {
  const lines = new Map<number, string[]>();
  for (const t of day.types) {
    if (t.rooms.length > 0) continue;
    const names = lines.get(t.slots) ?? [];
    const name = LISTED[t.key] ?? t.label.toLowerCase();
    if (!names.includes(name)) names.push(name);
    lines.set(t.slots, names);
  }
  return [...lines]
    .sort((a, b) => b[0] - a[0])
    .map(([slots, names]) => {
      const text = names.join(", ");
      return { hours: durationLabel(slots), names: text[0]!.toUpperCase() + text.slice(1) };
    });
}
