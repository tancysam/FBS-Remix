import assert from "node:assert/strict";
import { test } from "node:test";
import { nameMatches, orderCoBookers } from "../web/src/features/booking/coBookerOrder.ts";

// Made-up people, in the order FBS lists them for "alex tan": FBS matches each word anywhere in the name or
// email, so "tan" also finds "accountancy" in the first three emails.
const FOUND = [
  "ALEX KOH (alex.koh.2024@accountancy.example.edu)",
  "ALEX NG (alex.ng.2026@accountancy.example.edu)",
  "ALEX ONG (alex.ong.2025@accountancy.example.edu)",
  "ALEX TAN BEE (alex.tan.2025@computing.example.edu)",
  "ALEX TAN CEE (alex.t.2024@business.example.edu)",
  "TAN DEE ALEX (alex.tan.2026@computing.example.edu)",
  "TAN EE, ALEX (alex.te.2025@computing.example.edu)",
].map((label, i) => ({ id: String(i), label, credits: "" }));
const names = (list: { label: string }[]) => list.map((p) => p.label.split(" (")[0]);

test("people whose name has every word come before matches through the email", () => {
  assert.deepEqual(names(orderCoBookers(FOUND, "alex tan", [])), [
    "ALEX TAN BEE",
    "ALEX TAN CEE",
    "TAN DEE ALEX",
    "TAN EE, ALEX",
    "ALEX KOH",
    "ALEX NG",
    "ALEX ONG",
  ]);
});

test("people booked with recently come first, most recent first", () => {
  const recent = [FOUND[6]!, { id: "99", label: "SOMEONE ELSE (x@example.edu)", credits: "" }, FOUND[1]!];
  assert.deepEqual(names(orderCoBookers(FOUND, "alex tan", recent)).slice(0, 4), [
    "TAN EE, ALEX",
    "ALEX NG",
    "ALEX TAN BEE",
    "ALEX TAN CEE",
  ]);
});

test("a name matches on the start of its words, in any order", () => {
  assert.equal(nameMatches(FOUND[5]!.label, "al tan"), true);
  assert.equal(nameMatches(FOUND[6]!.label, "ee alex"), true);
  assert.equal(nameMatches(FOUND[0]!.label, "alex tan"), false);
  assert.equal(nameMatches(FOUND[3]!.label, "lex"), false);
  assert.equal(nameMatches(FOUND[3]!.label, ""), false);
});

test("a search no name matches keeps FBS's order", () => {
  assert.deepEqual(orderCoBookers(FOUND, "alex.te.2025@computing.example.edu", []), FOUND);
});
