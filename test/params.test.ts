import assert from "node:assert/strict";
import { test } from "node:test";
import { dateOf, needOf } from "../web/src/features/board/model.js";

test("the date param is used only when it is a real day from today on", () => {
  assert.equal(dateOf({ date: "2026-11-24" }, "2026-11-21"), "2026-11-24");
  assert.equal(dateOf({ date: "2026-11-20" }, "2026-11-21"), "2026-11-21");
  assert.equal(dateOf({ date: "soon" }, "2026-11-21"), "2026-11-21");
  assert.equal(dateOf({}, "2026-11-21"), "2026-11-21");
});

test("the time params default to any duration and any time of day", () => {
  assert.deepEqual(needOf({}), { slots: 1, from: 0, to: 48 });
  assert.deepEqual(needOf({ dur: "2" }), { slots: 2, from: 0, to: 48 });
  assert.deepEqual(needOf({ dur: "8", from: "20", to: "36" }), { slots: 8, from: 20, to: 36 });
  assert.deepEqual(needOf({ dur: "any" }), { slots: 1, from: 0, to: 48 });
});
