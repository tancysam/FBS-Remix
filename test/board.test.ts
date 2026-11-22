import assert from "node:assert/strict";
import { test } from "node:test";
import { chunkPriority, clampWindow, defaultWindowStart, openRange, partsDone, planAcrossRooms, readPick, shorterThatFits, startTimes, suggestRooms, waitFor } from "../web/src/features/board/model.js";

const clock = { today: "2026-11-20", nowIndex: 0 };
const day = "2026-11-21";
/** A day that is free in the given [from, to) slot ranges and booked otherwise. */
const cells = (...free: [number, number][]) =>
  Array.from({ length: 48 }, (_, i) => (free.some(([from, to]) => i >= from && i < to) ? "f" : "b")).join("");
const anyTime = (slots: number) => ({ slots, from: 0, to: 48 });

test("the window defaults to the wanted range, else now today, else 08:00", () => {
  assert.equal(defaultWindowStart(day, clock, anyTime(2)), 16);
  assert.equal(defaultWindowStart(clock.today, { ...clock, nowIndex: 27 }, anyTime(2)), 26);
  assert.equal(defaultWindowStart(day, clock, { slots: 2, from: 24, to: 36 }), 24);
});

test("the window stays inside the open hours", () => {
  assert.deepEqual(clampWindow(16, { first: 16, last: 44 }), { first: 16, last: 32 });
  assert.deepEqual(clampWindow(40, { first: 16, last: 44 }), { first: 28, last: 44 });
  assert.deepEqual(clampWindow(0, { first: 16, last: 44 }), { first: 16, last: 32 });
  assert.deepEqual(clampWindow(16, { first: 16, last: 24 }), { first: 16, last: 24 });
});

test("overnight unavailable cells do not pull the board away from bookable hours", () => {
  const fallback = { first: 16, last: 44 };
  const room = { cells: "u".repeat(17) + "bfp" + "u".repeat(28) };
  const range = openRange([room], fallback);
  assert.deepEqual(range, fallback);
  assert.deepEqual(clampWindow(defaultWindowStart(clock.today, clock, anyTime(2)), range), { first: 16, last: 32 });

  const earlyRoom = { cells: "u".repeat(13) + "pf" + "u".repeat(33) };
  assert.deepEqual(openRange([earlyRoom, room], fallback), { first: 12, last: 44 });
});

test("a chain of rooms covers a stretch no single room has", () => {
  const rooms = [
    { id: "a", name: "LKCSB GSR 2-1", cells: cells([20, 26]) },
    { id: "b", name: "SOA GSR 3-1", cells: cells([24, 34]) },
    { id: "c", name: "LKCSB GSR 2-2", cells: cells([24, 34]) },
  ];
  const plan = planAcrossRooms(rooms, day, clock, anyTime(12));
  // 10:00-13:00 then 13:00-16:00, staying in the same building when two rooms are equally good.
  assert.deepEqual(plan, [
    { roomId: "a", roomName: "LKCSB GSR 2-1", from: 20, to: 26 },
    { roomId: "c", roomName: "LKCSB GSR 2-2", from: 26, to: 32 },
  ]);
});

test("a chain uses the fewest rooms, keeps to the wanted range and avoids a half-hour stub", () => {
  const rooms = [
    { id: "a", name: "A 1", cells: cells([16, 23]) },
    { id: "b", name: "B 1", cells: cells([20, 24]) },
    { id: "c", name: "C 1", cells: cells([18, 30]) },
  ];
  assert.deepEqual(planAcrossRooms(rooms, day, clock, { slots: 8, from: 16, to: 24 }), [
    { roomId: "a", roomName: "A 1", from: 16, to: 22 },
    { roomId: "b", roomName: "B 1", from: 22, to: 24 },
  ]);
  assert.equal(planAcrossRooms(rooms, day, clock, anyTime(8))?.length, 1);
  assert.equal(planAcrossRooms(rooms, day, clock, anyTime(20)), undefined);
  assert.equal(planAcrossRooms(rooms, clock.today, { ...clock, nowIndex: 40 }, anyTime(4)), undefined);
});

test("the first two chunks load ahead of background work and the rest follow in order", () => {
  assert.equal(chunkPriority(0), "visible");
  assert.equal(chunkPriority(1), "visible");
  assert.equal(chunkPriority(2), "bulk");
  assert.equal(chunkPriority(7), "bulk");
});

test("the wait text says what is loading and how far a split search has got", () => {
  assert.match(waitFor("filters").title, /buildings and facility types/);
  assert.equal(waitFor("rooms").title, "Finding the rooms that match…");
  assert.doesNotMatch(waitFor("rooms").detail, /parts done/);
  assert.match(waitFor("rooms", { progress: { done: 6, total: 15 } }).detail, /It is remembered for next time\. 6 of 15 parts done\.$/);
  assert.equal(partsDone(), "");
  assert.equal(waitFor("availability", { sessionKnown: true }).title, "Checking which rooms are free…");
  assert.equal(waitFor("availability", { sessionKnown: false }).title, "Signing in and checking which rooms are free…");
  assert.match(waitFor("availability").detail, /top rooms come first/);
  assert.doesNotMatch(waitFor("availability", { onScreen: false }).detail, /top rooms/);
});

test("the finder lists each room's earliest opening, soonest first, favourites and longer stretches breaking ties", () => {
  const rooms = [
    { id: "a", name: "A", cells: cells([20, 24]) },
    { id: "b", name: "B", cells: cells([18, 20], [30, 40]) },
    { id: "c", name: "C", cells: cells([20, 22]), favourite: true },
    { id: "d", name: "D", cells: cells([20, 21]) },
  ];
  const list = suggestRooms(rooms, day, clock, anyTime(2));
  assert.deepEqual(list.map((s) => [s.roomId, s.from, s.to, s.until]), [["b", 18, 20, 20], ["c", 20, 22, 22], ["a", 20, 22, 24]]);
  assert.deepEqual(suggestRooms(rooms, day, clock, { slots: 2, from: 21, to: 48 }).map((s) => [s.roomId, s.from]), [["a", 21], ["b", 30]]);
});

test("the finder offers the longest shorter stretch when nothing is free long enough", () => {
  const rooms = [{ cells: cells([20, 23]) }, { cells: cells([30, 33]) }, { cells: cells([10, 11]) }];
  assert.deepEqual(shorterThatFits(rooms, day, clock, anyTime(4)), { slots: 3, rooms: 2 });
  assert.equal(shorterThatFits([{ cells: cells() }], day, clock, anyTime(4)), undefined);
});

test("start times stay inside open hours, leave room for the booking and skip what has begun", () => {
  const range = { first: 16, last: 44 };
  assert.deepEqual(startTimes(day, clock, range, 4).slice(0, 2), [16, 17]);
  assert.equal(startTimes(day, clock, range, 4).at(-1), 40);
  assert.equal(startTimes(clock.today, { ...clock, nowIndex: 33 }, range, 2)[0], 34);
  assert.deepEqual(startTimes(clock.today, { ...clock, nowIndex: 43 }, range, 2), []);
});

test("time chosen in the week view is read back from the address", () => {
  assert.deepEqual(readPick("18-21"), { from: 18, to: 21 });
  assert.deepEqual(readPick("18"), { from: 18, to: 19 });
  assert.equal(readPick("21-18"), undefined);
  assert.equal(readPick("40-49"), undefined);
  assert.equal(readPick("nine"), undefined);
});
