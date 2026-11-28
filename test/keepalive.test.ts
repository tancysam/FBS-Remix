import assert from "node:assert/strict";
import { test } from "node:test";
import { FbsClient } from "../src/client.js";
import { startKeepAlive } from "../src/keepalive.js";

const MIN = 60_000;
const NOW = 1_800_000_000_000;
const SIGNED_IN = "nr1Users=x; nr2Users=crf%3dCSRF%2b1%3d%3buid%3d5";
const flush = async () => {
  for (let i = 0; i < 20; i++) await new Promise<void>((r) => setImmediate(r));
};

function fixture(reply: (url: string) => Response) {
  const sent: string[] = [];
  const client = new FbsClient({
    cookies: () => SIGNED_IN,
    minGapMs: 0,
    fetch: (async (url: string | URL) => {
      sent.push(String(url));
      return reply(String(url));
    }) as unknown as typeof fetch,
  });
  const logs: string[] = [];
  return { client, sent, logs };
}

const identityReply = (url: string) =>
  url.endsWith("/ActionGetUsername")
    ? Response.json({ data: { Username: "jane" } })
    : Response.json({ data: { LoginResponse: { Token: "TOK", UserTypeText: "Student", AllowedMenus: "" } } });

test("pings once per idle interval and never at startup", async (t) => {
  t.mock.timers.enable({ apis: ["Date", "setTimeout"], now: NOW });
  const f = fixture(identityReply);
  await f.client.identity();
  const signInCalls = f.sent.length;
  const stop = startKeepAlive(f.client, { intervalMs: 20 * MIN, log: (m) => f.logs.push(m) });
  t.mock.timers.tick(1000);
  await flush();
  assert.equal(f.sent.length, signInCalls, "no ping at startup");
  t.mock.timers.tick(19 * MIN);
  await flush();
  assert.equal(f.sent.length, signInCalls);
  t.mock.timers.tick(MIN);
  await flush();
  assert.equal(f.sent.length, signInCalls + 1);
  assert.match(f.sent.at(-1)!, /ActionGetUsername$/);
  stop();
  t.mock.timers.tick(60 * MIN);
  await flush();
  assert.equal(f.sent.length, signInCalls + 1);
  assert.deepEqual(f.logs, []);
});

test("skips the ping while calls keep the session busy", async (t) => {
  t.mock.timers.enable({ apis: ["Date", "setTimeout"], now: NOW });
  const f = fixture(identityReply);
  await f.client.identity();
  const stop = startKeepAlive(f.client, { intervalMs: 20 * MIN, log: (m) => f.logs.push(m) });
  t.mock.timers.tick(20 * MIN);
  await flush();
  const afterPing = f.sent.length;

  t.mock.timers.tick(10 * MIN);
  await f.client.ping();
  assert.equal(f.sent.length, afterPing + 1);

  t.mock.timers.tick(10 * MIN);
  await flush();
  assert.equal(f.sent.length, afterPing + 1, "the manual ping reset the idle timer");
  t.mock.timers.tick(9 * MIN);
  await flush();
  assert.equal(f.sent.length, afterPing + 1);
  t.mock.timers.tick(MIN);
  await flush();
  assert.equal(f.sent.length, afterPing + 2);
  stop();
});

test("stops pinging a rejected session until the person rechecks the session", async (t) => {
  t.mock.timers.enable({ apis: ["Date", "setTimeout"], now: NOW });
  let username = "jane";
  const f = fixture((url) => url.endsWith("/ActionGetUsername")
    ? Response.json({ data: { Username: username } })
    : Response.json({ data: { LoginResponse: { Token: "TOK", UserTypeText: "Student", AllowedMenus: "" } } }));
  await f.client.identity();
  const signInCalls = f.sent.length;
  const stop = startKeepAlive(f.client, { intervalMs: 20 * MIN, log: (m) => f.logs.push(m) });

  username = "";
  t.mock.timers.tick(20 * MIN);
  await flush();
  assert.equal(f.sent.length, signInCalls + 1);
  assert.equal(f.logs.length, 1);
  assert.match(f.logs[0]!, /no longer says who is signed in/);

  t.mock.timers.tick(40 * MIN);
  await flush();
  assert.equal(f.sent.length, signInCalls + 1, "no pings while the session is rejected");
  assert.equal(f.sent.filter((url) => url.endsWith("/ActionLoginSSO")).length, 1,
    "keep-alive never signs in from the background");

  username = "jane";
  f.client.resumeSession();
  await f.client.verifyIdentity(true);
  const afterTool = f.sent.length;
  t.mock.timers.tick(20 * MIN);
  await flush();
  assert.equal(f.sent.length, afterTool + 1);
  assert.match(f.logs.at(-1)!, /reachable again/);
  stop();
});

test("does nothing until the board signs in", async (t) => {
  t.mock.timers.enable({ apis: ["Date", "setTimeout"], now: NOW });
  const f = fixture(identityReply);
  const stop = startKeepAlive(f.client, { intervalMs: 20 * MIN, log: (m) => f.logs.push(m) });
  t.mock.timers.tick(60 * MIN);
  await flush();
  assert.equal(f.sent.length, 0);

  await f.client.identity();
  const signInCalls = f.sent.length;
  t.mock.timers.tick(20 * MIN);
  await flush();
  assert.equal(f.sent.length, signInCalls + 1, "pings once the board is signed in");
  stop();
});

test("retries a failed ping within a minute instead of a full interval", async (t) => {
  t.mock.timers.enable({ apis: ["Date", "setTimeout"], now: NOW });
  let fail = false;
  const f = fixture((url) => {
    if (fail) throw new TypeError("fetch failed");
    return identityReply(url);
  });
  await f.client.identity();
  const signInCalls = f.sent.length;
  fail = true;
  const stop = startKeepAlive(f.client, { intervalMs: 20 * MIN, log: (m) => f.logs.push(m) });
  t.mock.timers.tick(20 * MIN);
  await flush();
  assert.equal(f.sent.length, signInCalls + 1);
  assert.match(f.logs[0]!, /fetch failed/);
  fail = false;
  t.mock.timers.tick(MIN);
  await flush();
  assert.equal(f.sent.length, signInCalls + 2);
  assert.match(f.logs.at(-1)!, /reachable again/);
  stop();
});
