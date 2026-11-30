import assert from "node:assert/strict";
import { test } from "node:test";
import type { MyBooking } from "../web/src/lib/api.js";
import { allowedRun, remainingSlots, slotsLeft, anyReached, bookedByRoomDay, limitsOn, roomType, untouched } from "../web/src/lib/limits.js";

const booking = (b: Partial<MyBooking>): MyBooking => ({
  booking_id: "1", space_id: "SP1", booking_for_id: "", reference: "", facility: "LKCSB GSR 2-1", date: "2026-11-30",
  start: "10:00", end: "11:00", status: "Confirmed", purpose: "", use_type: "", fee: "0", co_bookers: [], co_booker: false, booked_by: "", ...b,
});

test("a room's type and limit come from its name", () => {
  const slots = (name: string) => roomType(name)?.slots;
  assert.equal(slots("LKCSB GSR 2-1"), 8);
  assert.equal(slots("KGC-4.04-PR"), 6);
  assert.equal(slots("LKSLIB Project Room 5-2"), 6);
  assert.equal(slots("SCIS1 Meeting Pod 3-2"), 4);
  assert.equal(slots("SMUC Chatterbox 3-1"), 4);
  assert.equal(slots("LKSLIB Phone Booth 2.2"), 4);
  assert.equal(slots("SMUC Study Booth 4-5"), 4);
  assert.equal(slots("SMUC Jamming Room"), 4);
  assert.equal(slots("SOE/SCIS2 Seminar Room 4-1"), 8);
  assert.equal(slots("SMUC Active Learning Classroom 3-2"), 8);
  assert.equal(slots("Admin Badminton Court-1"), undefined);
});

test("someone else's booking you co-booked does not use your daily limits", () => {
  const out = bookedByRoomDay(
    [booking({ start: "10:00", end: "11:00" }), booking({ booking_id: "2", start: "14:00", end: "17:00", co_booker: true })],
    "2026-11-21",
  );
  assert.deepEqual(out, [{ roomId: "SP1", room: "LKCSB GSR 2-1", date: "2026-11-30", booked: 2, count: 1, pending: false }]);
  assert.equal(remainingSlots([booking({ start: "10:00", end: "14:00", co_booker: true })], "LKCSB GSR 2-1", "2026-11-30"), 8);
});

test("bookings are added up by room and day, skipping past days and cancelled ones, and pending is kept", () => {
  const out = bookedByRoomDay(
    [
      booking({ start: "10:00", end: "11:00" }),
      booking({ booking_id: "2", start: "14:00", end: "15:30", status: "Pending" }),
      booking({ booking_id: "3", status: "Cancelled", start: "16:00", end: "18:00" }),
      booking({ booking_id: "4", date: "2026-11-20" }),
      booking({ booking_id: "5", space_id: "SP2", facility: "KGC-4.04-PR", date: "2026-11-24", start: "20:00", end: "24:00" }),
    ],
    "2026-11-21",
  );
  assert.deepEqual(out, [
    { roomId: "SP2", room: "KGC-4.04-PR", date: "2026-11-24", booked: 8, count: 1, pending: false },
    { roomId: "SP1", room: "LKCSB GSR 2-1", date: "2026-11-30", booked: 5, count: 2, pending: true },
  ]);
});

const day = (room: string, date: string, booked: number, count = 1) => ({ roomId: room, room, date, booked, count, pending: false });

test("bookings add up across every room of a type, and each type has its own allowance", () => {
  const days = [
    day("LKCSB GSR 2-1", "2026-11-30", 2),
    day("LKCSB GSR 2-2", "2026-11-30", 2),
    day("LKSLIB Project Room 5-3", "2026-11-30", 2),
    day("SOE/SCIS2 Seminar Room 4-1", "2026-11-30", 4),
    day("Admin Fencing", "2026-11-30", 2),
  ];
  const mon = limitsOn(days, "2026-11-30");
  assert.deepEqual(mon.types.slice(0, 3).map((t) => [t.label, t.used, t.count]), [
    ["Group study rooms", 4, 2],
    ["Project rooms, Li Ka Shing level 5", 2, 1],
    ["Seminar rooms", 4, 1],
  ]);
  assert.deepEqual(mon.unknown.map((r) => r.room), ["Admin Fencing"]);
  assert.equal(anyReached(mon), false);
});

test("a meeting pod's single booking a day uses up its allowance, but not a phone booth's", () => {
  const sat = limitsOn([day("SCIS1 Meeting Pod 3-2", "2026-11-21", 2), day("LKSLIB Phone Booth 2.2", "2026-11-21", 1)], "2026-11-21");
  assert.equal(anyReached(sat), true);
  assert.deepEqual(sat.types.filter((t) => t.rooms.length).map((t) => [t.short, t.used]), [["Pods", 2], ["Phone booths", 1]]);
  assert.deepEqual(untouched(sat), [
    { hours: "4 h", names: "Group study rooms, classrooms, seminar rooms" },
    { hours: "3 h", names: "Project rooms" },
    { hours: "2 h", names: "Chatterboxes, study booths, SMUC rooms" },
  ]);
});

test("with nothing booked, every type is listed by hours alone", () => {
  assert.deepEqual(untouched(limitsOn([], "2026-11-21")).map((l) => `${l.hours}: ${l.names}`), [
    "4 h: Group study rooms, classrooms, seminar rooms",
    "3 h: Project rooms",
    "2 h: Chatterboxes, meeting pods, phone booths, study booths, SMUC rooms",
  ]);
});

test("a week selection stops at the remaining daily allowance from either end", () => {
  const date = "2026-11-30";
  const free = { from: 17, to: 34 };
  const room = "LKCSB GSR 2-2";
  assert.equal(allowedRun(free, 17, remainingSlots([], room, date))?.to, 25);
  const remaining = remainingSlots([booking({})], room, date);
  assert.equal(remaining, 6);
  assert.deepEqual(allowedRun(free, 17, remaining), { from: 17, to: 23 });
  assert.deepEqual(allowedRun(free, 29, remaining), { from: 24, to: 34 });
  assert.deepEqual(allowedRun(free, 17, remainingSlots([], "Unclassified room", date)), free);
  const usedPod = booking({ facility: "SCIS1 Meeting Pod 3-2" });
  assert.equal(allowedRun(free, 17, remainingSlots([usedPod], "SCIS1 Meeting Pod 3-3", date)), undefined);
});

test("staff are not held to a room type's daily allowance, and anyone else still is", () => {
  const mine = [booking({ facility: "SOE/SCIS2 Seminar Room 4-1", start: "09:00", end: "13:00" })];
  const room = "SOE/SCIS2 Seminar Room 4-2";
  assert.equal(slotsLeft({ userType: "Student" }, mine, room, "2026-11-30"), 0);
  assert.equal(slotsLeft({ userType: "Staff" }, mine, room, "2026-11-30"), Infinity);
  assert.equal(slotsLeft({ userType: "Student" }, [], room, "2026-11-30"), 8);
  assert.equal(slotsLeft({ userType: "Staff" }, [], room, "2026-11-30"), Infinity);
  // Until the account is known, the allowance applies: the cap is only lifted for an account FBS calls staff.
  assert.equal(slotsLeft(undefined, mine, room, "2026-11-30"), 0);
});
