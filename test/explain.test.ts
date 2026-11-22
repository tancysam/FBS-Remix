import assert from "node:assert/strict";
import { test } from "node:test";
import { explainBookingProblem } from "../web/src/features/booking/explain.js";

const slot = (reason: string) =>
  `FBS would not allow this slot: The specified booking of LKCSB GSR 3-27 on 21-Nov-2026 09:00 - 14:30 is invalid due to following error: ${reason}`;

test("a daily hour limit is read out of FBS's sentence", () => {
  const problem = explainBookingProblem(
    slot("The booking limit exceeded for Selected Facility. You are not allowed to book more than 4.00 hours in a day for Selected Facility"),
    "fbs",
  );
  assert.equal(problem.kind, "limit");
  assert.deepEqual(problem.kind === "limit" && [problem.slots, problem.period], [8, "day"]);
  assert.equal(problem.kind === "limit" && problem.reason, "The booking limit exceeded for this type of room. You are not allowed to book more than 4.00 hours in a day for this type of room.");
});

test("a limit on the number of bookings is read too", () => {
  const problem = explainBookingProblem(
    slot("The booking limit exceeded for Selected Facility. You are not allowed to book more than 1 bookings or 2.00 hours in a day for Selected Facility"),
    "fbs",
  );
  assert.deepEqual(problem.kind === "limit" && [problem.slots, problem.bookings, problem.period], [4, 1, "day"]);
});

test("a weekly limit of a half hour count is kept", () => {
  const problem = explainBookingProblem(slot("You are not allowed to book more than 2.5 hours in a week for Selected Facility"), "fbs");
  assert.deepEqual(problem.kind === "limit" && [problem.slots, problem.period], [5, "week"]);
});

test("an unknown rule keeps FBS's words without the repeated slot", () => {
  assert.deepEqual(explainBookingProblem(slot("insufficient credits"), "fbs"), { kind: "refused", reason: "Insufficient credits." });
  assert.deepEqual(explainBookingProblem("FBS said: Booking window is closed", "fbs"), { kind: "refused", reason: "Booking window is closed." });
});

test("a half hour taken since the board loaded names the time", () => {
  assert.deepEqual(explainBookingProblem("LKCSB GSR 3-27 is booked at 10:30 on 2026-11-21.", "invalid"), { kind: "taken", time: "10:30", status: "booked" });
  assert.deepEqual(explainBookingProblem("LKCSB GSR 3-27 has no 23:30 slot on 2026-11-21.", "invalid"), { kind: "taken", time: "23:30", status: "unavailable" });
});

test("a start in the past is its own case", () => {
  assert.deepEqual(explainBookingProblem("09:00 on 2026-11-21 has already passed.", "invalid"), { kind: "past" });
});

test("sign-in and connection problems are not blamed on FBS rules", () => {
  assert.equal(explainBookingProblem("FBS session expired or is not signed in.", "session").kind, "signed-out");
  assert.equal(explainBookingProblem("Cannot reach FBS. Check that you are on the SMU network, then try again.", "network").kind, "offline");
});

test("anything else is reported as a failure, not a refusal", () => {
  assert.deepEqual(explainBookingProblem("FBS returned no booking form for this slot, so it cannot be booked from here.", "fbs"), {
    kind: "failed",
    message: "FBS returned no booking form for this slot, so it cannot be booked from here.",
  });
  assert.equal(explainBookingProblem("Something went wrong in FBS Remix.", "internal").kind, "failed");
});
