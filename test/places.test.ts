import assert from "node:assert/strict";
import { test } from "node:test";
import { placeOn, type Places, rememberPlace } from "../web/src/lib/route.js";

const empty: Places = { pages: {} };

test("each page is remembered as it was left", () => {
  let places = rememberPlace(empty, { page: "find", params: { date: "2026-11-25", type: "T1", dur: "4" } }, "2026-11-21");
  places = rememberPlace(places, { page: "map", params: { floor: "scis1-2" } }, "2026-11-21");
  assert.equal(places.last, "map");
  assert.deepEqual(placeOn(places, "find", "2026-11-21"), { date: "2026-11-25", type: "T1", dur: "4" });
  assert.deepEqual(placeOn(places, "map", "2026-11-21"), { floor: "scis1-2" });
  assert.deepEqual(placeOn(places, "bookings", "2026-11-21"), {});
});

test("a time handed over from the map is not remembered", () => {
  const places = rememberPlace(empty, { page: "find", params: { focus: "R1", pick: "18-21" } }, "2026-11-21");
  assert.deepEqual(placeOn(places, "find", "2026-11-21"), { focus: "R1" });
});

test("on a later day the date goes back to today but the filters stay", () => {
  const places = rememberPlace(empty, { page: "find", params: { date: "2026-11-25", type: "T1" } }, "2026-11-21");
  assert.deepEqual(placeOn(places, "find", "2026-11-22"), { type: "T1" });
});
