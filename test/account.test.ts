import assert from "node:assert/strict";
import { test } from "node:test";
import { isCharge } from "../web/src/features/bookings/shapes.js";
import { creditBalance, feesText, feeText, isStaff, shortOfCredits } from "../web/src/lib/account.js";

// What the board had for the staff member who could not book: a staff account, a balance of 0, a fee of 120.75.
const staff = { userType: "Staff", credits: "0" };
const student = { userType: "Student", credits: "3533.42" };

test("staff are never short of e-credits, whatever the fee and balance", () => {
  assert.equal(shortOfCredits(120.75, staff), false);
  assert.equal(shortOfCredits(120.75, { userType: "Staff", credits: "0.00" }), false);
  assert.equal(shortOfCredits(120.75, { userType: "Staff", credits: "" }), false);
});

test("anyone else is short when the fee is more than their e-credits", () => {
  assert.equal(shortOfCredits(120.75, { userType: "Student", credits: "0" }), true);
  assert.equal(shortOfCredits(120.75, { userType: "Student", credits: "120.74" }), true);
  assert.equal(shortOfCredits(120.75, { userType: "Student", credits: "120.75" }), false);
  assert.equal(shortOfCredits(1.5, student), false);
  // FBS skips its check for "Staff" only, so an account type it does not name is held to e-credits as a student is.
  assert.equal(shortOfCredits(5, { userType: "", credits: "0" }), true);
});

test("a balance FBS did not report, or a fee not known yet, stops nobody", () => {
  assert.equal(shortOfCredits(120.75, { userType: "Student", credits: "" }), false);
  assert.equal(shortOfCredits(120.75, { userType: "Student" }), false);
  assert.equal(shortOfCredits(120.75, undefined), false);
  assert.equal(shortOfCredits(NaN, { userType: "Student", credits: "0" }), false);
});

test("staff have no e-credit balance to show", () => {
  assert.equal(isStaff(staff), true);
  assert.equal(isStaff(student), false);
  assert.equal(isStaff(undefined), false);
  assert.ok(Number.isNaN(creditBalance(staff)));
  assert.equal(creditBalance(student), 3533.42);
  assert.ok(Number.isNaN(creditBalance({ userType: "Student", credits: "" })));
});

test("a staff fee is in dollars, as FBS shows it, and anyone else's is in credits", () => {
  assert.equal(feeText("120.750000000000000", staff), "$120.75");
  assert.equal(feeText("120.750000000000000", student), "120.75 credits");
  assert.equal(feeText(1.5, student, "e-credits"), "1.50 e-credits");
  assert.equal(feeText(1.5, staff, "e-credits"), "$1.50");
  assert.equal(feeText("24.5", undefined), "24.50 credits");
});

test("several fees in one sentence keep the wording students had: the amounts, then the unit once", () => {
  assert.equal(feesText(["5", "3"], student, " + "), "5.00 + 3.00 credits");
  assert.equal(feesText(["5", "3"], student, ", ", "e-credits"), "5.00, 3.00 e-credits");
  assert.equal(feesText(["5"], student, " + "), "5.00 credits");
  // A dollar sign belongs to each amount.
  assert.equal(feesText(["5", "3"], staff, " + "), "$5.00 + $3.00");
  assert.equal(feesText(["5", "3"], staff, ", ", "e-credits"), "$5.00, $3.00");
});

test("a fee of nothing is not a charge, however FBS writes the zero", () => {
  for (const zero of ["", "0", "0.00", "0.000000000000000", " 0 "]) assert.equal(isCharge(zero), false, JSON.stringify(zero));
  for (const fee of ["1.50", "24.500000000000000", "0.01"]) assert.equal(isCharge(fee), true, fee);
  // Words FBS sends in place of an amount are kept, so a fee is never hidden for being unreadable.
  assert.equal(isCharge("A fee applies"), true);
});
