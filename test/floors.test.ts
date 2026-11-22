import assert from "node:assert/strict";
import { test } from "node:test";
import { FLOORS, KINDS, locate, spaceName, unlisted } from "../web/src/features/map/floors.js";
import { extent, grow, inside, outline, overlap, unitOf, widest } from "../web/src/features/map/geometry.js";
import { arrange, LETTERS, layOut, room, roomBlocks } from "../web/src/features/map/labels.js";

test("a room is found on its floor from its name", () => {
  const at = (name: string) => locate(name)?.space.id;
  assert.equal(at("SCIS1 GSR 2-3"), "gsr-2-3");
  assert.equal(at("SCIS1 Seminar Room 2-4"), "sr-2-4");
  assert.equal(at("SIS Group Study Room 2-1"), "gsr-2-1");
  assert.equal(locate("SCIS1 GSR 2-3")?.floor.id, "scis1-2");
  assert.equal(locate("LKCSB GSR 2-1")?.floor.id, "lkcsb-2");
  assert.equal(locate("SOE/SCIS2 GSR 4-8")?.space.id, "gsr-4-8");
  assert.equal(locate("SOE/SCIS2 Seminar Room 4-1")?.floor.id, "soe-4");
  assert.equal(locate("LKCSB Classroom 3-1")?.space.id, "cr-3-1");
  assert.equal(locate("LKS Library Project Room 5-1")?.floor.id, "lks-5");
  // The library as its 2022 plans number it, under the name FBS gives it.
  assert.equal(locate("LKSLIB Project Room 2-0")?.space.id, "pr-2-0");
  assert.equal(locate("LKSLIB Project Room 5-10")?.floor.id, "lks-5");
  assert.equal(locate("LKSLIB Project Room 4-18")?.space.id, "pr-4-18");
});

test("a room that is not on a drawn floor is not placed", () => {
  assert.equal(locate("SCIS1 GSR 9-1"), undefined);
  assert.equal(locate("SCIS1 GSR 2-99"), undefined);
  assert.equal(locate("LKSLIB Project Room 4-17"), undefined);
  assert.equal(locate("SCIS1 Meeting Pod 2-1"), undefined);
  assert.equal(locate("KGC-4.04-PR"), undefined);
  assert.equal(locate("Somewhere Else GSR 2-3"), undefined);
});

test("every bookable room on a plan has a name that leads back to it", () => {
  for (const floor of FLOORS) {
    const ids = floor.spaces.map((s) => s.id);
    assert.equal(new Set(ids).size, ids.length);
    for (const space of floor.spaces.filter((s) => s.kind !== "other")) assert.equal(locate(spaceName(floor, space))?.space, space);
  }
});

test("an outline is the corners of its path, clockwise, with curves cut into straight pieces", () => {
  assert.deepEqual(outline("M0,0 H10 V5 H0 Z"), [[0, 0], [10, 0], [10, 5], [0, 5]]);
  assert.deepEqual(outline("M0,0 V5 H10 V0 Z"), [[10, 0], [10, 5], [0, 5], [0, 0]]);
  const dome = outline("M0,10 V5 C0,0 10,0 10,5 V10 Z", 4);
  assert.equal(dome.length, 7);
  assert.deepEqual(dome[3], [5, 1.25]);
});

test("walls grow outwards and inwards from a room's outline by the same amount on every side", () => {
  const square = outline("M0,0 H10 V10 H0 Z");
  assert.deepEqual(grow(square, 1), [[-1, -1], [11, -1], [11, 11], [-1, 11]]);
  assert.deepEqual(extent(grow(square, -2)), { minX: 2, minY: 2, maxX: 8, maxY: 8 });
});

test("no two spaces on a floor overlap, and each sits on the floor with its label inside it", () => {
  for (const floor of FLOORS) {
    const slab = grow(outline(floor.slab), 3);
    const voids = (floor.voids ?? []).map((d) => outline(d));
    const shapes = floor.spaces.map((s) => ({ ...s, pts: outline(s.d) }));
    shapes.forEach((a, i) => {
      for (const b of shapes.slice(i + 1)) assert.equal(overlap(a.pts, b.pts), false, `${floor.id}: ${a.id} and ${b.id} overlap`);
      assert.ok(a.pts.every((p) => inside(p, slab)), `${floor.id}: ${a.id} sticks out of the slab`);
      assert.ok(!voids.some((v) => overlap(a.pts, v)), `${floor.id}: ${a.id} runs into a void`);
      assert.ok(inside(a.at, a.pts), `${floor.id}: the label of ${a.id} is outside it`);
    });
  }
});

test("the largest box of a shape that fits a room, centred on its label", () => {
  const square = outline("M0,0 H100 V100 H0 Z");
  assert.ok(Math.abs(widest(square, [50, 50], 1) - 100) < 0.01);
  assert.ok(Math.abs(widest(square, [50, 50], 4) - 100) < 0.01);
  assert.ok(Math.abs(widest(square, [25, 50], 1) - 50) < 0.01);
  assert.equal(widest(square, [150, 50], 1), 0);
  // An L: the box may not reach across the missing corner.
  const ell = outline("M0,0 H100 V40 H40 V100 H0 Z");
  assert.ok(widest(ell, [20, 20], 1) <= 40.01);
});

test("every bookable room is written with its letters, at one size where it fits, in its middle where it fits", () => {
  // The same size in the middle as anywhere, unless given.
  const r = (size: number, home = size) => ({ size, home });
  const rooms = new Map([
    ["a", { stack: r(14), line: r(10), turn: r(4) }],
    ["b", { stack: r(9), line: r(11), turn: r(4) }],
    ["c", { stack: r(3), line: r(5), turn: r(6) }],
    ["d", { stack: r(6), line: r(7), turn: r(12) }],
    // Fits two lines only off to one side, but one line in the middle: it stays in the middle.
    ["e", { stack: r(12, 6), line: r(13), turn: r(4) }],
    // Fits only off to one side.
    ["f", { stack: r(12, 6), line: r(8, 5), turn: r(4) }],
  ]);
  const others = new Map([
    ["stairs", { line: r(4), turn: r(12) }],
    ["print", { line: r(2), turn: r(2) }],
  ]);
  const placed = arrange(rooms, others, { most: 13, least: 8, faint: 7 });
  assert.deepEqual(placed.get("a"), { layout: "stack", size: 12 });
  assert.deepEqual(placed.get("b"), { layout: "line", size: 11 });
  assert.deepEqual(placed.get("c"), { layout: "line", size: 8, tag: true });
  assert.deepEqual(placed.get("d"), { layout: "turn", size: 12 });
  assert.deepEqual(placed.get("e"), { layout: "line", size: 12 });
  assert.deepEqual(placed.get("f"), { layout: "stack", size: 12, moved: true });
  assert.equal(placed.get("stairs")?.layout, "turn");
  assert.equal(placed.get("print")?.hidden, true);
});

test("a label sits in the middle of a plain room", () => {
  for (const floor of FLOORS.filter((f) => f.id === "lkcsb-3")) {
    const sr = floor.spaces.find((s) => s.id === "sr-3-8")!;
    const placed = layOut(floor, (s) => (s.id === sr.id ? { letters: [1.5, 0.75], number: [1.8, 1] } : undefined), 1, { most: 13, least: 1, faint: 1 }).get(sr.id)!;
    const box = extent(outline(sr.d));
    assert.ok(!placed.moved);
    assert.ok(Math.abs(placed.at[0] - (box.minX + box.maxX) / 2) < (box.maxX - box.minX) * 0.1);
  }
});

test("every bookable room on every floor is large enough to show its letters and number", () => {
  // About how wide the app's font writes: 0.6 em a figure or dash, 0.72 em a capital. At 13.5 units on a floor 940
  // across, a label is still 8 px on the narrowest plan the map page draws (40rem).
  const em = (text: string, size: number, wide: number): [number, number] => [text.length * wide * size, size];
  for (const floor of FLOORS) {
    const unit = unitOf(extent(outline(floor.slab)));
    for (const space of floor.spaces) {
      if (space.kind === "other") continue;
      const blocks = roomBlocks(em(KINDS[space.kind].short, LETTERS, 0.72), em(space.label, 1, 0.6));
      const best = Math.max(room(floor, space, blocks.stack).size, room(floor, space, blocks.line).size, room(floor, space, blocks.turn).size) / unit;
      assert.ok(best >= 13.5, `${floor.id}: ${space.id} only fits its label at ${best.toFixed(1)}`);
    }
  }
});

test("the map leaves off the rooms FBS does not list, once its list is in", () => {
  const floor = FLOORS.find((f) => f.id === "lks-5")!;
  const listed = new Set(["pr-5-1", "pr-5-2", "pr-5-9", "pr-5-10"]);
  const gone = unlisted(floor, listed, () => true);
  assert.ok(gone.includes("pr-5-8"));
  assert.ok(!gone.includes("pr-5-9"));
  assert.ok(!gone.some((id) => floor.spaces.find((s) => s.id === id)?.kind === "other"), "plain spaces stay");
  assert.deepEqual(unlisted(floor, listed, () => false), [], "nothing goes before FBS has answered");
  assert.deepEqual(unlisted(floor, new Set(), () => true), [], "a kind with no room listed at all is kept whole");
});
