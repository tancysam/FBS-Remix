import assert from "node:assert/strict";
import { test } from "node:test";
import { readCharges, readHours, weekdayOf } from "../web/src/features/board/hours.js";

test("an opening-hours line is split into its days and its times", () => {
  assert.deepEqual(readHours("Mon-Fri:08:30 - 22:30"), { days: "Mon–Fri", time: "08:30–22:30", covers: [1, 2, 3, 4, 5] });
  assert.deepEqual(readHours("Sat:08:30 - 17:00"), { days: "Sat", time: "08:30–17:00", covers: [6] });
  assert.deepEqual(readHours("Sun: 8:30-17:00"), { days: "Sun", time: "8:30–17:00", covers: [0] });
  assert.deepEqual(readHours("Sat, Sun:10:00 - 16:00").covers, [6, 0]);
  assert.deepEqual(readHours("Fri-Mon:10:00 - 16:00").covers, [5, 6, 0, 1]);
});

test("public holidays and lines that are not times are kept as FBS wrote them", () => {
  assert.deepEqual(readHours("PH:08:30 - 17:00"), { days: "Public holidays", time: "08:30–17:00", covers: [] });
  assert.deepEqual(readHours("Mon-Fri:Closed"), { days: "Mon–Fri", time: "Closed", covers: [1, 2, 3, 4, 5] });
  assert.deepEqual(readHours("24 hours"), { days: "", time: "24 hours", covers: [] });
  assert.deepEqual(readHours("Exam period:08:00 - 23:00").covers, []);
});

test("the weekday of a date", () => {
  assert.equal(weekdayOf("2026-11-21"), 6);
  assert.equal(weekdayOf("2026-11-22"), 0);
});

test("a unit that every charge shares is said once and taken off the items", () => {
  const charge = (id: string, name: string) => ({ id, name });
  assert.deepEqual(readCharges([charge("Term Peak (per hour)", "$78.40"), charge("Non-Term Non-Peak (Per Hour)", "$98.00")]), {
    unit: "per hour",
    rows: [{ item: "Term Peak", price: "$78.40" }, { item: "Non-Term Non-Peak", price: "$98.00" }],
  });
  assert.deepEqual(readCharges([charge("Term Peak (per hour)", "$78.40"), charge("Cleaning (per booking)", "$20.00")]), {
    unit: "",
    rows: [{ item: "Term Peak (per hour)", price: "$78.40" }, { item: "Cleaning (per booking)", price: "$20.00" }],
  });
  assert.deepEqual(readCharges([charge("Term Peak (per hour)", "$78.40"), charge("Deposit", "$50.00")]).unit, "");
  assert.deepEqual(readCharges([charge("", "$5.00")]), { unit: "", rows: [{ item: "Charge", price: "$5.00" }] });
  assert.deepEqual(readCharges([]), { unit: "", rows: [] });
});
