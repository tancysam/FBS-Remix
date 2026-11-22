import assert from "node:assert/strict";
import { test } from "node:test";
import { ANONYMOUS_CSRF, BASE } from "../src/config.js";
import { FbsClient, SessionError, csrfFromCookies, type Priority } from "../src/client.js";

const endpoint = "Common/InitializeUserSession/ActionGetUsername";
const dataEndpoint = "Common/Profile/DataActionFetchCredits";
const writeEndpoint = "MyBookingFlow/BookingsList/ActionMyBookingsCancelCS";
const SIGNED_IN = "nr1Users=x; nr2Users=crf%3dCSRF%2b1%3d%3buid%3d5";
const anonymousCookie = () => `nr1Users=x; nr2Users=crf%3d${encodeURIComponent(ANONYMOUS_CSRF)}%3buid%3d5`;

function fixture(status: number, body: string) {
  let sends = 0, refreshes = 0;
  const calls: { url: string; init: RequestInit }[] = [];
  const client = new FbsClient({
    cookies: () => SIGNED_IN,
    minGapMs: 0,
    fetch: (async (url: string | URL, init?: RequestInit) => {
      sends++;
      calls.push({ url: String(url), init: init ?? {} });
      return new Response(body, { status });
    }) as unknown as typeof fetch,
  });
  client.versions.refresh = async () => { refreshes++; };
  return { client, calls, sends: () => sends, refreshes: () => refreshes };
}

test("csrfFromCookies reads the token out of the URL-encoded cookie", () => {
  assert.equal(csrfFromCookies(SIGNED_IN), "CSRF+1=");
  assert.equal(csrfFromCookies(`nr2Users=crf%3d${encodeURIComponent(ANONYMOUS_CSRF)}%3buid%3d5`), ANONYMOUS_CSRF);
  assert.equal(csrfFromCookies("nr1Users=x"), undefined);
});

for (const body of ["<html>missing</html>", '{"data":{"Username":"wrong"}}']) {
  test("404 reports a changed screen regardless of body", async () => {
    const f = fixture(404, body);
    await assert.rejects(f.client.serverAction(endpoint, "view", {}), /screen.*changed/i);
    assert.equal(f.sends(), 1);
  });
}
for (const status of [201, 401, 403, 500]) {
  test(`HTTP ${status} never counts as success`, async () => {
    const f = fixture(status, '{"data":{"Username":"wrong"}}');
    await assert.rejects(f.client.serverAction(endpoint, "view", {}), new RegExp(`HTTP ${status}`));
  });
}
for (const status of [200, 503]) {
  test(`HTTP ${status} processes the JSON envelope`, async () => {
    const f = fixture(status, '{"data":{"Username":"jane"}}');
    assert.deepEqual(await f.client.serverAction(endpoint, "view", {}), { Username: "jane" });
  });
}
for (const flags of [
  { hasApiVersionChanged: true },
  { hasModuleVersionChanged: true },
  { hasApiVersionChanged: true, hasModuleVersionChanged: false },
]) {
  test(`a single version flag is accepted: ${JSON.stringify(flags)}`, async () => {
    const f = fixture(200, JSON.stringify({ versionInfo: flags, data: { Username: "jane" } }));
    assert.deepEqual(await f.client.serverAction(endpoint, "view", {}), { Username: "jane" });
    assert.equal(f.sends(), 1);
    assert.equal(f.refreshes(), 0);
  });
}
for (const write of [false, true]) {
  test(`both flags refresh but only reads retry (write=${write})`, async () => {
    const f = fixture(503, JSON.stringify({ versionInfo: { hasApiVersionChanged: true, hasModuleVersionChanged: true } }));
    await assert.rejects(f.client.serverAction(endpoint, "view", {}, { write }));
    assert.equal(f.sends(), write ? 1 : 2);
    assert.equal(f.refreshes(), 1);
  });
}
test("a preflight failure does not start the request gap", async (t) => {
  t.mock.timers.enable({ apis: ["Date", "setTimeout"], now: 10_000 });
  let cookies = anonymousCookie();
  const client = new FbsClient({
    cookies: () => cookies,
    fetch: (async () => new Response('{"data":{}}', { status: 200 })) as unknown as typeof fetch,
  });
  await assert.rejects(client.serverAction(endpoint, "view", {}), /Not signed in to FBS/);
  cookies = SIGNED_IN;
  let done = false;
  const pending = client.serverAction(endpoint, "view", {}).then(() => { done = true; });
  await new Promise<void>((resolve) => setImmediate(resolve));
  assert.equal(done, true, "nothing was sent, so the next request must not wait");
  await pending;
});

test("every request is same-origin, manual-redirect and free of browser-owned headers", async () => {
  const requests: { url: string; init: RequestInit }[] = [];
  const client = new FbsClient({
    cookies: () => SIGNED_IN,
    minGapMs: 0,
    fetch: (async (url: string | URL, init?: RequestInit) => {
      requests.push({ url: String(url), init: init ?? {} });
      const target = String(url);
      if (target.endsWith("/ActionGetUsername")) return Response.json({ data: { Username: "jane" } });
      if (target.endsWith("/ActionLoginSSO")) return Response.json({ data: { LoginResponse: { Token: "T" } } });
      return Response.json({ data: { Out1: "5" } });
    }) as unknown as typeof fetch,
  });
  await client.identity();
  await client.withSession(() => client.dataAction(dataEndpoint, "Common.Profile", {}));
  assert.equal(requests.length, 3);
  for (const { url, init } of requests) {
    const headers = new Headers(init.headers);
    for (const name of ["Cookie", "User-Agent", "Referer", "Origin"]) {
      assert.equal(headers.has(name), false, `${name} is left to the browser`);
    }
    assert.deepEqual([...headers.keys()].sort(), ["accept", "content-type", "x-csrftoken"]);
    assert.equal(init.credentials, "same-origin");
    assert.equal(init.redirect, "manual");
    assert.ok(url.startsWith(`${BASE}`), `${url} is outside the FBSM app`);
  }
  assert.equal(new Headers(requests[0]!.init.headers).get("x-csrftoken"), "CSRF+1=");
});

test("version refresh reads only FBSM pages", async () => {
  const urls: string[] = [];
  const client = new FbsClient({
    cookies: () => SIGNED_IN,
    minGapMs: 0,
    fetch: (async (url: string | URL) => {
      urls.push(String(url));
      return new Response(JSON.stringify({ manifest: { versionToken: "V", urlVersions: {} } }), { status: 200 });
    }) as unknown as typeof fetch,
  });
  await assert.rejects(client.versions.refresh());
  assert.equal(urls.length, 1);
  assert.ok(urls[0]!.startsWith(`${BASE}`), urls[0]);
});

for (const [label, cookie] of [
  ["the anonymous CSRF token", anonymousCookie()],
  ["no nr2Users cookie", "nr1Users=x"],
] as const) {
  test(`a POST with ${label} sends nothing`, async () => {
    let sends = 0;
    const client = new FbsClient({
      cookies: () => cookie,
      minGapMs: 0,
      fetch: (async () => { sends++; return Response.json({ data: {} }); }) as unknown as typeof fetch,
    });
    await assert.rejects(client.serverAction(endpoint, "view", {}), /Not signed in to FBS/);
    await assert.rejects(client.dataAction(dataEndpoint, "Common.Profile", {}), /Not signed in to FBS/);
    assert.equal(sends, 0);
  });
}

test("a redirect answer means the session is gone", async () => {
  for (const reply of [
    () => new Response(null, { status: 302 }),
    () => ({ type: "opaqueredirect", status: 0, ok: false }) as unknown as Response,
  ]) {
    let sends = 0;
    const client = new FbsClient({
      cookies: () => SIGNED_IN,
      minGapMs: 0,
      fetch: (async () => { sends++; return reply(); }) as unknown as typeof fetch,
    });
    await assert.rejects(client.serverAction(endpoint, "view", {}), SessionError);
    await assert.rejects(client.serverAction(endpoint, "view", {}), /asked for a sign-in/);
    assert.equal(sends, 2);
  }
});

function sessionFixture() {
  let expired = false;
  let permanent = false;
  let expireAtUsername = false;
  let username = "jane";
  let logins = 0, writes = 0, usernames = 0;
  const sentTokens: unknown[] = [];
  const requests: { url: string; init: RequestInit }[] = [];
  const expiredReply = () => Response.json({ exception: { name: "NotRegisteredException" } }, { status: 503 });

  const fetchImpl = (async (url: string | URL, init?: RequestInit) => {
    const target = String(url);
    requests.push({ url: target, init: init ?? {} });
    const headers = new Headers(init?.headers);
    for (const name of ["Cookie", "User-Agent", "Referer", "Origin"]) {
      assert.equal(headers.has(name), false, `${name} is left to the browser`);
    }
    assert.equal(init?.credentials, "same-origin");
    assert.equal(init?.redirect, "manual");
    assert.ok(target.startsWith(`${BASE}`), `${target} is outside the FBSM app`);
    if (target.endsWith("/ActionGetUsername")) {
      usernames++;
      if (expireAtUsername) { expireAtUsername = false; return expiredReply(); }
      if (permanent) return expiredReply();
      return Response.json({ data: { Username: username } });
    }
    if (target.endsWith("/ActionLoginSSO")) {
      if (permanent) return expiredReply();
      const token = `token-${logins}`;
      logins++;
      return Response.json({ data: { LoginResponse: { Token: token, UserTypeText: "Student", AllowedMenus: "" } } });
    }
    if (target.endsWith(writeEndpoint)) {
      writes++;
      const failing = expired || permanent;
      expired = false;
      return failing ? expiredReply() : Response.json({ data: {} });
    }
    assert.ok(target.endsWith(dataEndpoint), `unexpected request ${target}`);
    sentTokens.push(JSON.parse(String(init?.body)).clientVariables.ClientToken);
    const failing = expired || permanent;
    expired = false;
    return failing ? expiredReply() : Response.json({ data: { Out1: "5" } });
  }) as unknown as typeof fetch;

  const client = new FbsClient({ cookies: () => SIGNED_IN, fetch: fetchImpl, minGapMs: 0 });
  return {
    client, sentTokens, requests,
    expire: (permanentFailure = false) => { expired = true; permanent = permanentFailure; },
    expireBeforeWrite: () => { expireAtUsername = true; },
    switchUser: () => { username = "someone else"; },
    logins: () => logins,
    usernames: () => usernames,
    writes: () => writes,
    getCredits: () => client.withSession(() => client.dataAction(dataEndpoint, "Common.Profile", {})),
    cancel: () => client.withSession(() => client.serverAction(writeEndpoint, "view", {}, { write: true }), true),
  };
}

test("an expired read is rebuilt with a new backend token", async () => {
  const f = sessionFixture();
  await f.client.identity();
  f.expire();
  assert.deepEqual(await f.getCredits(), { Out1: "5" });
  assert.deepEqual(f.sentTokens, ["token-0", "token-1"]);
  assert.equal(f.logins(), 2);
  assert.equal(f.usernames(), 2);
});

test("renewal and read retry are attempted only once", async () => {
  const f = sessionFixture();
  await f.client.identity();
  f.expire(true);
  await assert.rejects(f.getCredits(), SessionError);
  assert.deepEqual(f.sentTokens, ["token-0"]);
  assert.equal(f.logins(), 1);
  assert.equal(f.usernames(), 2, "one sign-in attempt, then one renewal attempt");
  assert.equal(f.client.signedIn, false);
});

test("a write re-checks the account and renews before submitting", async () => {
  const f = sessionFixture();
  await f.client.identity();
  f.expireBeforeWrite();
  await f.cancel();
  assert.equal(f.logins(), 2);
  assert.equal(f.writes(), 1);
});

test("a write that received an auth error is never resent", async () => {
  const f = sessionFixture();
  await f.client.identity();
  f.expire();
  await assert.rejects(f.cancel(), /not retried.*Check My Bookings or Tasks/);
  assert.equal(f.writes(), 1);
  assert.equal(f.logins(), 1, "no renewal after a write may have landed");
  assert.equal(f.client.signedIn, false);
});

test("refuses recovery into a different account", async () => {
  const f = sessionFixture();
  await f.client.identity();
  f.switchUser();
  await assert.rejects(f.cancel(), /account in this browser changed/);
  assert.equal(f.writes(), 0);
});

test("a request to any other host is blocked before it is sent", async () => {
  let sends = 0;
  const client = new FbsClient({
    cookies: () => "nr2Users=crf%3dx%3buid%3d5",
    fetch: (async () => { sends++; return new Response("{}"); }) as typeof fetch,
    minGapMs: 0,
  });
  const getText = (client as unknown as { getText(url: string): Promise<string> }).getText.bind(client);
  await assert.rejects(getText("https://example.com/FBSMobile_UI/moduleservices/moduleinfo"), /other than FBS/);
  assert.equal(sends, 0);
});

test("every request passes through the shared gate", async () => {
  let gated = 0;
  const client = new FbsClient({
    cookies: () => "nr2Users=crf%3dx%3buid%3d5",
    fetch: (async () => new Response('{"data":{"Username":"jane"}}')) as typeof fetch,
    minGapMs: 0,
    gate: (send) => { gated++; return send(); },
  });
  await client.serverAction("Common/InitializeUserSession/ActionGetUsername", "view", {});
  assert.equal(gated, 1);
});

const deferred = () => {
  let release!: () => void;
  const promise = new Promise<void>((resolve) => { release = resolve; });
  return { promise, release };
};

/** Holds the queue until `release`, so what is queued meanwhile is compared on its own merits. */
function blocked(client: FbsClient) {
  const gate = deferred();
  const first = client.withSession(() => gate.promise);
  return { release: () => { gate.release(); return first; } };
}

test("operations run most urgent first and first in, first out among equals", async () => {
  const client = new FbsClient({ cookies: () => SIGNED_IN, minGapMs: 0 });
  const hold = blocked(client);
  const order: string[] = [];
  const op = (name: string, priority?: Priority) => client.withSession(async () => { order.push(name); }, false, { priority });
  const all = [
    op("normal 1"), op("bulk", "bulk"), op("idle", "idle"), op("user", "user"),
    op("normal 2", "normal"), op("visible", "visible"), op("user 2", "user"), op("default"),
  ];
  await hold.release();
  await Promise.all(all);
  assert.deepEqual(order, ["user", "user 2", "visible", "normal 1", "normal 2", "default", "bulk", "idle"]);
});

test("a write is a user operation unless told otherwise", async () => {
  const { client } = tagged(() => undefined);
  const order: string[] = [];
  const hold = blocked(client);
  const read = client.withSession(async () => { order.push("read"); });
  const write = client.withSession(async () => { order.push("write"); }, true);
  const idleWrite = client.withSession(async () => { order.push("idle write"); }, true, { priority: "idle" });
  await hold.release();
  await Promise.all([read, write, idleWrite]);
  assert.deepEqual(order, ["write", "read", "idle write"]);
});

test("a priority function is read when the queue picks, not when the operation is queued", async () => {
  const client = new FbsClient({ cookies: () => SIGNED_IN, minGapMs: 0 });
  const hold = blocked(client);
  const order: string[] = [];
  let level: Priority = "bulk";
  const follower = client.withSession(async () => { order.push("follower"); }, false, { priority: () => level });
  const other = client.withSession(async () => { order.push("other"); });
  level = "user";
  await hold.release();
  await Promise.all([follower, other]);
  assert.deepEqual(order, ["follower", "other"]);
});

test("a priority function that throws counts as normal and does not break the queue", async () => {
  const client = new FbsClient({ cookies: () => SIGNED_IN, minGapMs: 0 });
  const hold = blocked(client);
  const order: string[] = [];
  const broken = client.withSession(async () => { order.push("broken"); }, false, {
    priority: () => { throw new Error("gone"); },
  });
  const bulk = client.withSession(async () => { order.push("bulk"); }, false, { priority: "bulk" });
  const normal = client.withSession(async () => { order.push("normal"); });
  await hold.release();
  await Promise.all([broken, bulk, normal]);
  assert.deepEqual(order, ["broken", "normal", "bulk"]);
});

test("a failed operation does not stall the ones behind it", async () => {
  const client = new FbsClient({ cookies: () => SIGNED_IN, minGapMs: 0 });
  const hold = blocked(client);
  const failing = client.withSession(async () => { throw new Error("boom"); }, false, { priority: "user" });
  const after = client.withSession(async () => "after");
  const failed = assert.rejects(failing, /boom/);
  await hold.release();
  await failed;
  assert.equal(await after, "after");
});

/** A site that logs the `who` tag of every tagged request and can react to one. */
function tagged(onTag: (tag: string, client: FbsClient) => void) {
  const log: string[] = [];
  const client: FbsClient = new FbsClient({
    cookies: () => SIGNED_IN,
    minGapMs: 0,
    fetch: (async (url: string | URL, init?: RequestInit) => {
      const target = String(url);
      if (target.endsWith("/ActionGetUsername")) return Response.json({ data: { Username: "jane" } });
      if (target.endsWith("/ActionLoginSSO")) return Response.json({ data: { LoginResponse: { Token: "T" } } });
      const body = JSON.parse(String(init?.body));
      const tag = body.inputParameters?.who ?? body.screenData?.variables?.who;
      log.push(tag);
      onTag(tag, client);
      return Response.json({ data: {} });
    }) as unknown as typeof fetch,
  });
  return { client, log };
}
const credits = (client: FbsClient, who: string) => client.dataAction(dataEndpoint, "Common.Profile", { who });
const cancel = (client: FbsClient, who: string) => client.serverAction(writeEndpoint, "view", { who }, { write: true });

test("a yielding read pauses between its requests for a more urgent operation and then finishes", async () => {
  let urgent: Promise<unknown> | undefined;
  const { client, log } = tagged((tag, c) => {
    if (tag === "long 1") urgent = c.withSession(() => credits(c, "urgent"), false, { priority: "user" });
  });
  const long = client.withSession(async () => {
    await credits(client, "long 1");
    await credits(client, "long 2");
    await credits(client, "long 3");
    return "done";
  }, false, { priority: "bulk", yields: true });
  assert.equal(await long, "done");
  await urgent;
  assert.deepEqual(log, ["long 1", "urgent", "long 2", "long 3"]);
});

test("a paused read only yields to what is strictly more urgent", async () => {
  let queued: Promise<unknown>[] = [];
  const { client, log } = tagged((tag, c) => {
    if (tag === "long 1") {
      queued = [
        c.withSession(() => credits(c, "same"), false, { priority: "normal" }),
        c.withSession(() => credits(c, "lower"), false, { priority: "bulk" }),
      ];
    }
  });
  await client.withSession(async () => {
    await credits(client, "long 1");
    await credits(client, "long 2");
  }, false, { priority: "normal", yields: true });
  await Promise.all(queued);
  assert.deepEqual(log, ["long 1", "long 2", "same", "lower"]);
});

test("an operation that runs during a pause may itself yield to something more urgent still", async () => {
  const queued: Promise<unknown>[] = [];
  const { client, log } = tagged((tag, c) => {
    if (tag === "idle 1") {
      queued.push(c.withSession(async () => {
        await credits(c, "bulk 1");
        await credits(c, "bulk 2");
      }, false, { priority: "bulk", yields: true }));
    }
    if (tag === "bulk 1") queued.push(c.withSession(() => credits(c, "user"), false, { priority: "user" }));
  });
  await client.withSession(async () => {
    await credits(client, "idle 1");
    await credits(client, "idle 2");
  }, false, { priority: "idle", yields: true });
  await Promise.all(queued);
  assert.deepEqual(log, ["idle 1", "bulk 1", "user", "bulk 2", "idle 2"]);
});

test("a read without yields is never paused", async () => {
  let urgent: Promise<unknown> | undefined;
  const { client, log } = tagged((tag, c) => {
    if (tag === "long 1") urgent = c.withSession(() => credits(c, "urgent"), false, { priority: "user" });
  });
  await client.withSession(async () => {
    await credits(client, "long 1");
    await credits(client, "long 2");
  }, false, { priority: "bulk" });
  await urgent;
  assert.deepEqual(log, ["long 1", "long 2", "urgent"]);
});

test("a write is never paused, even when yields is passed", async () => {
  let urgent: Promise<unknown> | undefined;
  const { client, log } = tagged((tag, c) => {
    if (tag === "write 1") urgent = c.withSession(() => credits(c, "urgent"), false, { priority: "user" });
  });
  await client.withSession(async () => {
    await cancel(client, "write 1");
    await cancel(client, "write 2");
  }, true, { priority: "idle", yields: true });
  await urgent;
  assert.deepEqual(log, ["write 1", "write 2", "urgent"]);
});

test("a failed operation that ran during a pause does not fail the paused one", async () => {
  let urgent: Promise<unknown> | undefined;
  const { client, log } = tagged((tag, c) => {
    if (tag === "long 1") {
      urgent = c.withSession(async () => { throw new Error("boom"); }, false, { priority: "user" });
      urgent.catch(() => undefined);
    }
  });
  const result = await client.withSession(async () => {
    await credits(client, "long 1");
    await credits(client, "long 2");
    return "done";
  }, false, { priority: "bulk", yields: true });
  assert.equal(result, "done");
  await assert.rejects(urgent!, /boom/);
  assert.deepEqual(log, ["long 1", "long 2"]);
});

test("username is known once signed in and sends nothing", async () => {
  const { client, log } = tagged(() => undefined);
  assert.equal(client.username, undefined);
  await client.identity();
  assert.equal(client.username, "jane");
  assert.deepEqual(log, []);
});
