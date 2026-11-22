/**
 * The demos' stand-in for `src/service.ts`, swapped in at build time: made-up rooms and free times, so the whole app
 * can run outside FBS.
 * Nothing here talks to a network. By default `book(…, true)` refuses, so even a slip cannot pretend to book.
 * The extension's demo page (built with `__FBS_DEMO_BOOKS__` by `extension/vite.demo.config.ts`) keeps pretend
 * bookings in memory instead, so reviewers can go through booking, My bookings and cancelling. They last until
 * the tab is closed or reloaded.
 */
declare const __FBS_DEMO_BOOKS__: boolean | undefined;
const PRETEND = typeof __FBS_DEMO_BOOKS__ !== "undefined" && __FBS_DEMO_BOOKS__ === true;
const sgt = () => new Date(Date.now() + 8 * 3600_000);
const todaySgt = () => sgt().toISOString().slice(0, 10);
const nowIndexSgt = () => {
  const d = sgt();
  return d.getUTCHours() * 2 + (d.getUTCMinutes() >= 30 ? 1 : 0);
};

const TYPES = [
  { id: "GSR", name: "Group Study Room" },
  { id: "SR", name: "Seminar Room" },
  { id: "PR", name: "Project Room" },
];
const BUILDINGS = [
  { id: "LKS", name: "Li Ka Shing Library" },
  { id: "SCIS1", name: "School of Computing and Information Systems 1" },
  { id: "SOE", name: "School of Economics/School of Computing and Information Systems 2" },
];
const ROOMS = [
  ["r1", "LKS GSR 2-1", "GSR", "LKS"],
  ["r2", "LKS GSR 2-2", "GSR", "LKS"],
  ["r3", "LKS GSR 3-1", "GSR", "LKS"],
  ["r4", "LKS GSR 3-4", "GSR", "LKS"],
  ["r5", "LKS GSR 4-2", "GSR", "LKS"],
  ["r6", "SCIS1 GSR 2-1", "GSR", "SCIS1"],
  ["r7", "SCIS1 GSR 2-3", "GSR", "SCIS1"],
  ["r8", "SCIS1 GSR 3-2", "GSR", "SCIS1"],
  ["r9", "SOE/SCIS2 GSR 3-1", "GSR", "SOE"],
  ["r10", "SOE/SCIS2 GSR 4-5", "GSR", "SOE"],
  ["r11", "SCIS1 SR 3-1", "SR", "SCIS1"],
  ["r12", "SOE/SCIS2 SR 2-4", "SR", "SOE"],
] as const;

/** A fixed pattern per room and day: closed at night, mostly free, a few bookings. */
function cells(id: string, date: string): string {
  let seed = [...(id + date)].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7);
  const rand = () => ((seed = (seed * 1103515245 + 12345) >>> 0) / 2 ** 32);
  const out: string[] = [];
  for (let i = 0; i < 48; i++) out.push(i < 16 || i >= 46 ? "c" : "f");
  for (let n = 0; n < 4; n++) {
    const start = 16 + Math.floor(rand() * 28);
    const len = 1 + Math.floor(rand() * 4);
    for (let i = start; i < Math.min(start + len, 46); i++) out[i] = rand() < 0.15 ? "p" : "b";
  }
  // Pretend bookings fill their half hours, as a real booking would.
  for (const b of made) {
    if (b.space_id !== id || b.date !== date || /cancel/i.test(b.status)) continue;
    for (let i = slotIndex(b.start); i < slotIndex(b.end); i++) out[i] = "b";
  }
  return out.join("");
}

const slotIndex = (hhmm: string) => {
  const [h, m] = hhmm.split(":").map(Number);
  return (h ?? 0) * 2 + ((m ?? 0) >= 30 ? 1 : 0);
};

interface PretendBooking {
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
}

/** Bookings made in this tab, plus one to start with so My bookings has something to show. */
const made: PretendBooking[] = [];
let nextRef = 1;
function pretendBook(spaceId: string, date: string, start: string, end: string, purpose: string): PretendBooking {
  const n = nextRef++;
  const booking = {
    booking_id: `demo-${n}`,
    space_id: spaceId,
    booking_for_id: "",
    reference: `DEMO-${String(n).padStart(4, "0")}`,
    facility: nameOf(spaceId),
    date,
    start,
    end,
    status: "Confirmed",
    purpose,
    use_type: "Study",
    fee: "0.00",
    co_bookers: [],
  };
  made.push(booking);
  return booking;
}

const filters = {
  buildings: BUILDINGS,
  levels: [
    { id: "2", name: "Level 2" },
    { id: "3", name: "Level 3" },
    { id: "4", name: "Level 4" },
  ],
  facilityTypes: TYPES,
  capacities: [
    { id: "4", name: "4 and above" },
    { id: "8", name: "8 and above" },
  ],
  equipment: [{ id: "tv", name: "TV screen" }],
};

const wait = <T>(value: T, ms = 250) => new Promise<T>((r) => setTimeout(() => r(value), ms));

interface Query {
  building?: string;
  type?: string;
  level?: string;
}
const match = (q: Query) =>
  ROOMS.filter(([, name, type, building]) => (!q.type || q.type === type) && (!q.building || q.building === building) && (!q.level || name.includes(` ${q.level}-`))).map(
    ([id, name]) => ({ id, name }),
  );
const nameOf = (id: string) => ROOMS.find((r) => r[0] === id)?.[1] ?? id;

if (PRETEND) {
  const tomorrow = new Date(Date.parse(todaySgt()) + 86_400_000).toISOString().slice(0, 10);
  pretendBook("r6", tomorrow, "14:00", "15:00", "Project discussion");
}

export function createService() {
  return {
    async session() {
      return wait({ today: todaySgt(), nowIndex: nowIndexSgt(), signedIn: true, username: "DEMO.STUDENT", userType: "Student", credits: "100.00" });
    },
    announcements: () =>
      wait({
        announcements: [
          {
            title: "Frozen Period for Teaching Facilities",
            body: '<p>Teaching facilities (seminar rooms and classrooms) <b>cannot be booked from 1 to 14 Dec</b> while the term timetable is set.</p><ul><li>Group study rooms are not affected.</li><li>Bookings made before 20 Nov stay.</li></ul><p>Questions: <a href="mailto:fbs@smu.edu.sg">fbs@smu.edu.sg</a><script>alert(1)</script><img src=x onerror="alert(2)"></p>',
          },
          { title: "Library level 4 closed on 28 Nov", body: "&lt;p&gt;Maintenance from 8 am to 6 pm.&lt;/p&gt;" },
        ],
      }),
    filters: () => wait(filters),
    rooms: (q: Query) => wait({ rooms: match(q) }),
    remembered: { rooms: () => undefined, filters: () => undefined },
    roomDetails: (id: string) =>
      wait({
        name: nameOf(id),
        building: "Li Ka Shing Library",
        type: "Group Study Room",
        capacity: "6",
        description: "A demo room with a whiteboard and a TV screen.",
        term_hours: ["Mon to Fri, 8:00 to 23:00"],
        non_term_hours: ["Mon to Fri, 8:30 to 21:00"],
        charges: [],
      }),
    schedule: (date: string, ids: string[]) =>
      wait({ date, today: todaySgt(), nowIndex: nowIndexSgt(), fetchedAt: Date.now(), rooms: ids.map((id) => ({ id, name: nameOf(id), cells: cells(id, date), info: {} })) }, 400),
    coBookers: () => wait({ required: 0, matches: [] }),
    async book(b: { spaceId: string; date: string; start: string; end: string; purpose?: string }, confirm = false) {
      if (confirm && !PRETEND) throw new Error("This is a demo, so nothing can be booked.");
      if (confirm) {
        const n = pretendBook(b.spaceId, b.date, b.start, b.end, b.purpose ?? "");
        return wait({
          status: "booked",
          booked: true,
          bookings: [{ reference: n.reference, state: n.status, facility: n.facility, date: n.date, start: n.start, end: n.end, fee: n.fee }],
        });
      }
      return wait({
        status: "preview",
        booked: false,
        missing: [],
        would_book: [
          { facility: nameOf(b.spaceId), date: b.date, start: b.start, end: b.end, purpose: b.purpose ?? "", use_type: "Study", fee: "0.00", co_bookers: [], needs_approval: false },
        ],
        options: {
          use_types: [{ id: "study", name: "Study" }],
          booking_usages: [],
          course_codes: [],
          events: [],
          academic_use_type: "",
          co_bookers_required: 0,
          needs_approval: false,
        },
      });
    },
    bookings: () => wait({ bookings: made.map((b) => ({ ...b })) }),
    tasks: () => wait({ tasks: [] }),
    async cancel(ids: string[], _reason = "", confirm = false) {
      const targets = made.filter((b) => ids.includes(b.booking_id));
      if (!PRETEND || targets.length === 0) throw new Error("This is a demo.");
      if (!confirm) return wait({ status: "preview", cancelled: false, would_cancel: targets.map((b) => ({ ...b })), cancellation_fees: [] });
      for (const b of targets) b.status = "Cancelled";
      return wait({ status: "cancelled", cancelled: true, fbs_messages: [] });
    },
    edit: () => Promise.reject(new Error(PRETEND ? "Editing is not part of the demo. Cancel the booking and book again instead." : "This is a demo.")),
    transfer: () => Promise.reject(new Error("This is a demo.")),
    respondToTask: () => Promise.reject(new Error("This is a demo.")),
  };
}
