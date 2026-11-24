import type { Announcement, Filters, MyBooking, Option, RoomDetails, SessionInfo, Task } from "../lib/api";
import { addDays, indexToTime } from "../lib/time";
import { idList } from "../../../src/ids.js";

/**
 * The made-up world of practice mode: a few buildings, sixteen rooms, a week of availability, some bookings and
 * requests. Everything is worked out from "today" in Singapore, so the practice always looks current. Nothing
 * here is real, and nothing here is sent anywhere.
 */

export interface DemoClock {
  today: string;
  nowIndex: number;
}

export type DemoKind = "gsr" | "sr" | "cr" | "pr";

export interface DemoRoom {
  id: string;
  /** What FBS calls it. Every name is one `features/map/floors.ts` `locate()` places on a drawn floor, so the map works. */
  name: string;
  kind: DemoKind;
  building: string;
  level: string;
  capacity: number;
  equipment: string[];
  /** Credits per hour. */
  rate: number;
  about: string;
}

const B = { scis1: "B-SCIS1", lkcsb: "B-LKCSB", soa: "B-SOA", lks: "B-LKS" } as const;
const T = { gsr: "T-GSR", sr: "T-SR", cr: "T-CR", pr: "T-PR" } as const;
const E = { vc: "E-VC", board: "E-BOARD", screen: "E-SCREEN" } as const;

export const DEMO_BUILDINGS: Option[] = [
  { id: B.scis1, name: "School of Computing and Information Systems 1" },
  { id: B.lkcsb, name: "Lee Kong Chian School of Business" },
  { id: B.soa, name: "School of Accountancy" },
  { id: B.lks, name: "Li Ka Shing Library" },
];

const LEVELS: Option[] = [
  { id: "L2", name: "Level 2" },
  { id: "L3", name: "Level 3" },
  { id: "L4", name: "Level 4" },
  { id: "L5", name: "Level 5" },
];

const TYPES: Option[] = [
  { id: T.gsr, name: "Group Study Room" },
  { id: T.sr, name: "Seminar Room" },
  { id: T.cr, name: "Classroom" },
  { id: T.pr, name: "Project Room" },
];

const room = (n: number, name: string, kind: DemoKind, building: string, level: string, capacity: number, equipment: string[], rate: number, about: string): DemoRoom => ({
  id: `DEMO-${String(n).padStart(2, "0")}`,
  name,
  kind,
  building,
  level,
  capacity,
  equipment,
  rate,
  about,
});

/**
 * Group study rooms come first, because the board starts on them, and the first of them is the room the tour
 * practises in. It sits on SCIS1 level 2, which is also the floor the map step shows.
 */
export const DEMO_ROOMS: DemoRoom[] = [
  room(1, "SCIS1 GSR 2-3", "gsr", B.scis1, "L2", 6, [E.screen, E.board], 1, "Screen with a laptop cable, and a whiteboard."),
  room(2, "SCIS1 GSR 2-1", "gsr", B.scis1, "L2", 6, [E.board], 1, "Whiteboard."),
  room(3, "SCIS1 GSR 2-5", "gsr", B.scis1, "L2", 8, [E.screen], 1, "Screen with a laptop cable."),
  room(4, "SCIS1 GSR 3-2", "gsr", B.scis1, "L3", 6, [E.board], 1, "Whiteboard."),
  room(5, "SCIS1 GSR 3-4", "gsr", B.scis1, "L3", 10, [E.screen, E.vc], 1, "Video conferencing kit."),
  room(6, "LKCSB GSR 2-5", "gsr", B.lkcsb, "L2", 6, [E.screen], 1, "Screen with a laptop cable."),
  room(7, "LKCSB GSR 2-12", "gsr", B.lkcsb, "L2", 8, [E.board], 1, "Whiteboard."),
  room(8, "SOA GSR 2-3", "gsr", B.soa, "L2", 6, [E.board], 1, "Whiteboard."),
  room(9, "SOA GSR 3-1", "gsr", B.soa, "L3", 10, [E.screen, E.board], 1, "Screen and a whiteboard."),
  room(10, "SCIS1 Seminar Room 2-1", "sr", B.scis1, "L2", 30, [E.screen, E.vc], 2, "Projector and video conferencing kit."),
  room(11, "SCIS1 Seminar Room 3-2", "sr", B.scis1, "L3", 24, [E.screen], 2, "Projector."),
  room(12, "LKCSB Seminar Room 2-6", "sr", B.lkcsb, "L2", 40, [E.screen, E.board], 2, "Projector and a whiteboard."),
  room(13, "SOA Seminar Room 3-1", "sr", B.soa, "L3", 20, [E.screen], 2, "Projector."),
  room(14, "LKCSB Classroom 2-1", "cr", B.lkcsb, "L2", 50, [E.screen, E.board], 3, "Tiered seating, projector."),
  room(15, "LKS Library Project Room 4-2", "pr", B.lks, "L4", 8, [E.screen], 1, "Screen with a laptop cable."),
  room(16, "LKS Library Project Room 5-1", "pr", B.lks, "L5", 10, [E.screen, E.board], 1, "Screen and a whiteboard."),
];

const KIND_TYPE: Record<DemoKind, string> = T;
const EQUIPMENT: Option[] = [
  { id: E.vc, name: "Video conferencing" },
  { id: E.board, name: "Whiteboard" },
  { id: E.screen, name: "Screen or projector" },
];
const CAPACITIES: Option[] = ["6", "10", "20", "40"].map((n) => ({ id: n, name: `${n} or more people` }));

export const DEMO_USER = { username: "demo.user.2025", userType: "Student", credits: 48.5 };

/** The people the co-booker search can find. Their addresses are made up, like everything here. */
export const DEMO_PEOPLE: (Option & { email: string; credits: string })[] = [
  { id: "P-1", name: "Student 1", email: "student1@example.edu", credits: "40.00" },
  { id: "P-2", name: "Student 2", email: "student2@example.edu", credits: "36.50" },
  { id: "P-3", name: "Student 3", email: "student3@example.edu", credits: "30.00" },
  { id: "P-4", name: "Student 4", email: "student4@example.edu", credits: "42.00" },
  { id: "P-5", name: "Student 5", email: "student5@example.edu", credits: "48.00" },
];

/** How many co-bookers a room asks for. Seminar rooms and classrooms ask for one; the rest for none. */
export const coBookersNeeded = (room: DemoRoom): number => (room.kind === "sr" || room.kind === "cr" ? 1 : 0);

/**
 * Made-up notices for the megaphone, in the simple HTML FBS keeps its own in. None of this is from SMU,
 * and nothing in it is true of any real day or room.
 */
export const DEMO_NOTICES: Announcement[] = [
  {
    title: "Practice notice: rooms closed for a made-up event",
    body: "<p><u>Practice notice: rooms closed for a made-up event</u></p><p>The <strong>Seminar Rooms</strong> on level 3 are closed for a pretend open house.</p><ul><li>Group study rooms stay open as usual.</li><li>Bookings already made are kept.</li></ul>",
  },
  {
    title: "Practice notice: a longer break between classes",
    body: "<p>Rooms now stay free for ten minutes between classes, so a booking may start a little later than you expect. This is made-up text for the practice copy.</p><p>Questions? Write to <a href=\"mailto:help@example.edu\">help@example.edu</a> (not a real address).</p>",
  },
];

export function demoFilters(building = ""): Filters {
  const levels = building ? LEVELS.filter((l) => DEMO_ROOMS.some((r) => r.building === building && r.level === l.id)) : LEVELS;
  return {
    buildings: DEMO_BUILDINGS.map((o) => ({ ...o })),
    levels: levels.map((o) => ({ ...o })),
    facilityTypes: TYPES.map((o) => ({ ...o })),
    capacities: CAPACITIES.map((o) => ({ ...o })),
    equipment: EQUIPMENT.map((o) => ({ ...o })),
  };
}

export function demoSession(clock: DemoClock, credits: number): SessionInfo {
  return { today: clock.today, nowIndex: clock.nowIndex, signedIn: true, username: DEMO_USER.username, userType: DEMO_USER.userType, credits: credits.toFixed(2) };
}

export const roomById = (id: string) => DEMO_ROOMS.find((r) => r.id === id);
export const roomByName = (name: string) => DEMO_ROOMS.find((r) => r.name === name);
export const typeName = (room: DemoRoom) => TYPES.find((t) => t.id === KIND_TYPE[room.kind])!.name;
export const buildingName = (room: DemoRoom) => DEMO_BUILDINGS.find((b) => b.id === room.building)!.name;

/** Whether `room` passes the filters of a room search. A blank filter matches everything; a list matches any of its IDs. */
export function matches(room: DemoRoom, q: { building?: string; level?: string; type?: string; capacity?: string; equipment?: string }): boolean {
  const buildings = idList(q.building);
  const types = idList(q.type);
  return (
    (buildings.length === 0 || buildings.includes(room.building)) &&
    (!q.level || room.level === q.level) &&
    (types.length === 0 || types.includes(KIND_TYPE[room.kind])) &&
    (!q.capacity || room.capacity >= Number(q.capacity)) &&
    (!q.equipment || room.equipment.includes(q.equipment))
  );
}

export function roomDetails(room: DemoRoom): RoomDetails {
  return {
    name: room.name,
    building: buildingName(room),
    type: typeName(room),
    capacity: String(room.capacity),
    description: room.about,
    term_hours: ["Mon-Fri:08:00 - 22:00", "Sat:08:00 - 17:00"],
    non_term_hours: ["Mon-Fri:08:00 - 18:00"],
    charges: [
      { id: "Term Peak (per hour)", name: room.rate.toFixed(2) },
      { id: "Term Non-Peak (per hour)", name: (room.rate / 2).toFixed(2) },
    ],
  };
}

/** The half hours rooms can be booked in: 08:00 to 22:00. */
export const OPEN = { from: 16, to: 44 };

/** The stretch of the first room that the tour asks the person to drag across. */
export interface DragRun {
  roomId: string;
  date: string;
  /** First half hour, and one past the last. Six of them: three hours. */
  from: number;
  to: number;
}

const RUN_SLOTS = 6;
/** After this half hour (15:00) today no longer has room for the run, so practice starts on tomorrow. */
const LATEST_NOW = 30;

/** The day the tour works on: today, or tomorrow when too little of today is left to practise on. */
export const demoDay = (clock: DemoClock): string => (clock.nowIndex <= LATEST_NOW ? clock.today : addDays(clock.today, 1));

export function dragRun(clock: DemoClock): DragRun {
  const date = demoDay(clock);
  // Two hours ahead of now at least, so it stays in the future for as long as the tour lasts.
  const from = date === clock.today ? Math.max(20, clock.nowIndex + 4) : 20;
  return { roomId: DEMO_ROOMS[0]!.id, date, from, to: from + RUN_SLOTS };
}

function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const WHY = ["Project meeting", "Study group", "Tutorial prep", "Interview practice", "Revision", "Club planning", "Thesis discussion", "Presentation rehearsal"];

const range = (from: number, to: number) => `${indexToTime(from)} - ${indexToTime(to)}`;

export interface DayCells {
  cells: string[];
  info: Record<number, string[]>;
}

/**
 * One room's day: open from 08:00 to 22:00, with a believable mix of free time, bookings and a few waiting for
 * approval. The same room and day always give the same answer. In the first room the run to drag across is
 * left clearly free, with a booking on each side so its edges are easy to see.
 */
export function baseDay(roomIndex: number, dayOffset: number, run?: { from: number; to: number }): DayCells {
  const cells = Array<string>(48).fill("-");
  const info: Record<number, string[]> = {};
  for (let i = OPEN.from; i < OPEN.to; i++) cells[i] = "f";
  const rand = rng(roomIndex * 101 + dayOffset * 17 + 7);

  const block = (from: number, to: number, code: "b" | "p" | "u", why: string) => {
    for (let i = from; i < to; i++) {
      cells[i] = code;
      info[i] = [`Booking Time: ${range(from, to)}`, why];
    }
  };
  const clear = (from: number, to: number) => {
    for (let i = Math.max(from, OPEN.from); i < Math.min(to, OPEN.to); i++) if (cells[i] !== "f") return false;
    return true;
  };
  const guarded = (from: number, to: number) => run !== undefined && from < run.to + 3 && to > run.from - 3;

  // One room is shut for maintenance on the second day, so "unavailable" is on the board too.
  if (roomIndex === 6 && dayOffset === 1) block(OPEN.from, OPEN.from + 8, "u", "Closed for maintenance");
  // The first room is quiet on the run's day; the others have a normal week.
  const count = roomIndex === 0 ? 3 : 2 + Math.floor(rand() * 3) + (dayOffset === 0 && roomIndex % 4 === 3 ? 2 : 0);
  for (let n = 0, tries = 0; n < count && tries < 40; tries++) {
    const length = 2 + Math.floor(rand() * 5);
    const from = OPEN.from + Math.floor(rand() * (OPEN.to - OPEN.from - length));
    if (!clear(from, from + length) || guarded(from, from + length)) continue;
    const pending = rand() < 0.22;
    block(from, from + length, pending ? "p" : "b", pending ? "Waiting for approval" : WHY[Math.floor(rand() * WHY.length)]!);
    n++;
  }
  if (run) {
    block(run.from - 3, run.from, "b", "Statistics tutorial");
    block(run.to, run.to + 3, "p", "Waiting for approval");
  }
  return { cells, info };
}

export const slotsBetween = (start: string, end: string) => {
  const idx = (t: string) => Number(t.slice(0, 2)) * 2 + (Number(t.slice(3, 5)) >= 30 ? 1 : 0);
  return { from: idx(start), to: idx(end) };
};

/** A booking as FBS lists it. */
export type DemoBooking = MyBooking;

export function seedBookings(clock: DemoClock): DemoBooking[] {
  const day = (n: number) => addDays(clock.today, n);
  const make = (n: number, roomNumber: number, date: string, start: string, end: string, purpose: string, status: string, coBookers: string[] = []): DemoBooking => {
    const r = DEMO_ROOMS[roomNumber]!;
    const hours = (slotsBetween(start, end).to - slotsBetween(start, end).from) / 2;
    return {
      booking_id: `SB-${1000 + n}`,
      space_id: r.id,
      booking_for_id: "P-0",
      reference: `BK-${20400 + n}`,
      facility: r.name,
      date,
      start,
      end,
      status,
      purpose,
      use_type: "Project Discussion",
      fee: (hours * r.rate).toFixed(2),
      co_bookers: coBookers,
      co_booker: false,
      booked_by: "DEMO USER",
    };
  };
  return [
    make(1, 2, day(1), "14:00", "16:00", "CS201 project meeting", "Confirmed", ["Student 1 <student1@example.edu>"]),
    make(2, 14, day(2), "10:00", "12:00", "Thesis writing session", "Confirmed"),
    make(3, 7, day(-1), "15:00", "17:00", "Revision with friends", "Confirmed"),
    make(4, 5, day(-3), "11:00", "12:00", "Group call", "Cancelled"),
    // Someone else's booking that added you as a co-booker: it shows who made it and has Edit and Cancel switched off.
    { ...make(5, 2, day(3), "09:00", "11:00", "Marketing case prep", "Confirmed"), co_booker: true, booked_by: "STUDENT 4" },
  ];
}

export function seedTasks(clock: DemoClock): Task[] {
  const day = (n: number) => `${addDays(clock.today, n)} 00:00:00`;
  const task = (n: number, roomNumber: number, date: string, start: string, end: string, by: string, purpose: string): Task => {
    const r = DEMO_ROOMS[roomNumber]!;
    return {
    ActivityID: `ACT-${500 + n}`,
    AttachedObjectID: `SB-${2200 + n}`,
    ReferenceNo: `BK-${20570 + n}`,
    Status: "Pending",
    TaskType: "Co-booker confirmation",
    SpaceName: r.name,
    BuildingName: buildingName(r),
    FloorName: LEVELS.find((l) => l.id === r.level)!.name,
    DateText: date,
    StartTime: start,
    EndTime: end,
    RequestedBy: by,
    Purpose: purpose,
    };
  };
  return [
    task(1, 1, day(2), "13:00", "15:00", "Student 1 <student1@example.edu>", "Statistics group project"),
    task(2, 6, day(3), "16:00", "17:30", "Student 2 <student2@example.edu>", "Case study discussion"),
    task(3, 8, day(4), "10:00", "12:00", "Student 3 <student3@example.edu>", "Accounting tutorial revision"),
  ];
}
