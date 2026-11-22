import assert from "node:assert/strict";
import { test } from "node:test";
import { KeptCache } from "../src/cache.js";

const HOUR = 3600_000;

test("a kept entry is fresh for a while, then only kept, then gone", (t) => {
  t.mock.timers.enable({ apis: ["Date"], now: 1_000_000 });
  const cache = new KeptCache<string>(HOUR, 3 * HOUR, 12);
  cache.set("a", "one");
  assert.equal(cache.get("a")?.value, "one");
  t.mock.timers.tick(2 * HOUR);
  assert.equal(cache.get("a"), undefined);
  assert.equal(cache.kept("a")?.value, "one");
  assert.equal(cache.freshEntries().size, 0);
  t.mock.timers.tick(2 * HOUR);
  assert.equal(cache.kept("a"), undefined);
});

test("only the newest entries are kept", (t) => {
  t.mock.timers.enable({ apis: ["Date"], now: 1_000_000 });
  const cache = new KeptCache<number>(HOUR, 3 * HOUR, 3);
  for (const key of ["a", "b", "c", "d"]) {
    cache.set(key, 1);
    t.mock.timers.tick(10);
  }
  assert.deepEqual(Object.keys(cache.toJSON()).sort(), ["b", "c", "d"]);
  cache.set("b", 2);
  cache.set("e", 3);
  assert.deepEqual(Object.keys(cache.toJSON()).sort(), ["b", "d", "e"]);
});
