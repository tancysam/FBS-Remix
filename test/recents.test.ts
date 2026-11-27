import assert from "node:assert/strict";
import { test } from "node:test";
import { addRecents, cleanRecents, recentsKey } from "../web/src/features/booking/BookingRecents.tsx";

const bob = { id: "9", label: "BOB TAN (bob@example.edu)", credits: "12.5" };
const amy = { id: "7", label: "AMY LIM (amy@example.edu)", credits: "" };

test("each account keeps its suggestions under its own key", () => {
  assert.equal(recentsKey("jane.2024"), "fbs.recents.jane.2024");
  assert.equal(recentsKey(" Jane.2024 "), recentsKey("jane.2024"));
  assert.notEqual(recentsKey("jane.2024"), recentsKey("john.2025"));
});

test("a booking's purpose and people go to the front without repeats", () => {
  let r = addRecents(cleanRecents(undefined), "Project meeting", [bob]);
  r = addRecents(r, "  Study  ", [amy, bob]);
  r = addRecents(r, "Project meeting", []);
  assert.deepEqual(r.recentPurposes, ["Project meeting", "Study"]);
  assert.deepEqual(r.recentPeople.map((p) => p.id), ["7", "9"]);
});

test("the lists stay short", () => {
  let r = cleanRecents(null);
  for (let i = 0; i < 12; i++) r = addRecents(r, `Purpose ${i}`, [{ id: String(i), label: `P${i}`, credits: "" }]);
  assert.equal(r.recentPurposes.length, 4);
  assert.equal(r.recentPeople.length, 8);
  assert.equal(r.recentPurposes[0], "Purpose 11");
});

test("damaged or older stored values cannot break the forms", () => {
  assert.deepEqual(cleanRecents("nonsense"), { recentPurposes: [], recentPeople: [] });
  assert.deepEqual(cleanRecents([bob]), { recentPurposes: [], recentPeople: [] });
  assert.deepEqual(
    cleanRecents({ recentPurposes: ["Study", 4, ""], recentPeople: [bob, { id: 3 }, null, { id: "8", label: "X" }] }),
    { recentPurposes: ["Study"], recentPeople: [bob, { id: "8", label: "X", credits: "" }] },
  );
});
