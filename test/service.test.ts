import assert from "node:assert/strict";
import { test } from "node:test";
import { FbsApiError, SessionError, type FbsClient } from "../src/client.js";
import { createService, type ListStore, type SavedLists } from "../src/service.js";
import { todaySgt } from "../src/grid.js";
import {
  CANCEL, CREATE, CREDITS, DATE, GET_USERNAME, GRID, EDIT, LOGIN_SSO, OTHER_DATE, SCHEDULE, SEARCH, SEARCH_BOOKINGS, TASK, fakeSite, ok, opt,
  writeSite,
} from "./fake-site.js";

const BOOK = { purpose: "Test booking", useType: "U1", coBookers: ["bob"] };
const slot = { spaceId: "SP1", date: DATE, start: "14:00", end: "15:00" };

type SessionStatus = {
  today: string; nowIndex: number; signedIn: boolean;
  username?: string; userType?: string; credits?: string; message?: string;
};
const sessionStatus = async (client: FbsClient): Promise<SessionStatus> =>
  (await createService(client).session()) as SessionStatus;

test("session reports the signed-in user, credits and clock", async () => {
  const site = fakeSite();
  const out = await sessionStatus(site.client);
  assert.equal(out.signedIn, true);
  assert.equal(out.username, "jane.2024");
  assert.equal(out.userType, "Student");
  assert.equal(out.credits, "60.00");
  assert.equal(out.today, todaySgt());
  assert.equal(typeof out.nowIndex, "number");
});

test("a staff session never asks FBS for e-credits, which its own menu hides from staff", async () => {
  const site = fakeSite({ [LOGIN_SSO]: () => ({ LoginResponse: { Token: "TOK", UserTypeText: "Staff", AllowedMenus: "", ErrorMessage: "" } }) });
  const out = await sessionStatus(site.client);
  assert.equal(out.signedIn, true);
  assert.equal(out.userType, "Staff");
  assert.equal(out.credits, "");
  assert.equal(site.count(CREDITS), 0);
});

test("a session recheck stops using the cached identity after sign-out or an account switch", async () => {
  for (const [next, message] of [
    ["", /no longer says who is signed in/],
    ["someone.else", /account in this browser changed/],
  ] as const) {
    let username = "jane.2024";
    const site = fakeSite({ [GET_USERNAME]: () => ({ Username: username }) });
    const service = createService(site.client);
    assert.equal((await service.session()).signedIn, true);

    username = next;
    const status = await service.session();
    assert.equal(status.signedIn, false);
    assert.match(status.message!, message);
    assert.equal(site.client.username, undefined);
  }
});

test("session reports signed out with a message instead of throwing", async () => {
  const site = fakeSite({}, { cookies: "" });
  const out = await sessionStatus(site.client);
  assert.equal(out.signedIn, false);
  assert.match(out.message!, /Not signed in to FBS/);
  assert.equal(out.today, todaySgt());
  assert.equal(site.calls.length, 0);
});

for (const [kind, reject] of [
  ["HTTP 401", () => new Response(null, { status: 401 })],
  ["schedule result with code 401", () => ({ BookingScheduleResponseCS: { IsSuccess: false, ResultCode: "401" } })],
  ["OutSystems exception", () => Response.json({ exception: { name: "System.Exception", message: "401 Unauthorized" } })],
] as const) {
  test(`${kind} stops queued schedules until an explicit sign-in check succeeds`, async () => {
    let denied = true;
    const site = fakeSite({ [SCHEDULE]: () => denied ? reject() : { BookingScheduleResponseCS: ok(GRID) } });
    const service = createService(site.client);
    await service.session();
    let notices = 0;
    site.client.onSessionEnded = () => { notices++; };
    const before = site.calls.length;
    const batches = Array.from({ length: 16 }, (_, i) => service.schedule(DATE, [`SP${i + 1}`]));
    for (const result of await Promise.allSettled(batches)) assert.equal(result.status, "rejected");
    assert.equal((await service.session()).signedIn, false);
    await assert.rejects(service.schedule(DATE, ["SP1"]), SessionError);
    await site.client.ping().catch((err) => assert.ok(err instanceof SessionError));
    assert.equal(site.calls.length - before, 1);
    assert.equal(notices, 1);

    denied = false;
    assert.equal((await service.session(true)).signedIn, true);
    assert.equal((await service.schedule(DATE, ["SP1"])).rooms.length, 1);
  });
}

test("a board batch abandoned before its turn sends no request", async () => {
  const site = fakeSite();
  const service = createService(site.client);
  const controller = new AbortController();
  const batch = service.schedule(DATE, ["SP1"], false, "bulk", controller.signal);
  controller.abort();
  await assert.rejects(batch, { name: "AbortError" });
  assert.equal(site.calls.length, 0);
});

test("schedule returns 48 half-hour cells per room", async () => {
  const site = fakeSite();
  const out = await createService(site.client).schedule(DATE, ["SP1"]);
  assert.equal(out.date, DATE);
  assert.equal(out.rooms.length, 1);
  const room = out.rooms[0]!;
  assert.equal(room.id, "SP1");
  assert.equal(room.name, "GSR 2-1");
  assert.equal(room.cells.length, 48);
  assert.match(room.cells, /^[fbpuc-]{48}$/);
  assert.equal(room.cells.slice(28, 31), "ffb");
});

test("a repeated schedule call is served from the cache and fresh bypasses it", async () => {
  const site = fakeSite();
  const service = createService(site.client);
  await service.schedule(DATE, ["SP1"]);
  await service.schedule(DATE, ["SP1"]);
  assert.equal(site.count(SCHEDULE), 1);
  await service.schedule(DATE, ["SP1"], true);
  assert.equal(site.count(SCHEDULE), 2);
});

test("a confirmed write clears the schedule cache, a dry run does not", async () => {
  const dry = fakeSite();
  const dryService = createService(dry.client);
  await dryService.schedule(DATE, ["SP1"]);
  assert.equal((await dryService.cancel(["SB1"])).status, "preview");
  await dryService.schedule(DATE, ["SP1"]);
  assert.equal(dry.count(SCHEDULE), 1);

  const site = fakeSite();
  const service = createService(site.client);
  await service.schedule(DATE, ["SP1"]);
  assert.equal((await service.cancel(["SB1"], "", true)).status, "cancelled");
  await service.schedule(DATE, ["SP1"]);
  assert.equal(site.count(SCHEDULE), 2);
});

test("room search caches across dates and fresh bypasses it", async () => {
  const site = fakeSite();
  const service = createService(site.client);
  const first = await service.rooms({ date: DATE, type: "T1" });
  const second = await service.rooms({ date: OTHER_DATE, type: "T1" });
  assert.deepEqual(first.rooms, [{ id: "SP1", name: "GSR 2-1" }]);
  assert.deepEqual(second.rooms, first.rooms);
  assert.equal(site.count(SEARCH), 1);
  await service.rooms({ date: OTHER_DATE, type: "T1", fresh: true });
  assert.equal(site.count(SEARCH), 2);
});

test("schedule rejects no ids, too many ids and bad dates", async () => {
  const site = fakeSite();
  const service = createService(site.client);
  await assert.rejects(service.schedule(DATE, []), /between 1 and 10/);
  await assert.rejects(service.schedule(DATE, Array.from({ length: 11 }, (_, i) => `R${i}`)), /between 1 and 10/);
  await assert.rejects(service.schedule("5-Jan", ["SP1"]), /YYYY-MM-DD/);
  await assert.rejects(service.rooms({ date: "not-a-date" }), /YYYY-MM-DD/);
  assert.equal(site.calls.length, 0);
});

test("a booking is a dry run until confirm is exactly true", async () => {
  const previewSite = fakeSite();
  const preview = await createService(previewSite.client).book({ ...slot, ...BOOK });
  assert.equal(preview.status, "preview");
  assert.equal(preview.booked, false);
  assert.equal(previewSite.count(CREATE), 0);

  const site = fakeSite();
  const done = await createService(site.client).book({ ...slot, ...BOOK }, true);
  assert.equal(done.status, "booked");
  assert.equal((done.bookings as any[])[0].reference, "BK-1001");
  assert.equal(site.count(CREATE), 1);
});

for (const value of ["true", 1]) {
  test(`confirm ${JSON.stringify(value)} is treated as a dry run`, async () => {
    const site = fakeSite();
    const out = await createService(site.client).book({ ...slot, ...BOOK }, value as unknown as boolean);
    assert.equal(out.status, "preview");
    assert.equal(site.count(CREATE), 0);
  });
}

test("cancel previews then sends the cancel exactly once", async () => {
  const previewSite = fakeSite();
  const preview = await createService(previewSite.client).cancel(["SB1"], "Plans changed");
  assert.equal(preview.status, "preview");
  assert.equal(preview.cancelled, false);
  assert.equal(previewSite.count(CANCEL), 0);

  const site = fakeSite();
  const done = await createService(site.client).cancel(["SB1"], "Plans changed", true);
  assert.equal(done.status, "cancelled");
  assert.equal(done.cancelled, true);
  assert.equal(site.count(CANCEL), 1);
  assert.deepEqual(site.callsTo(CANCEL)[0]!.body.inputParameters.MyBookingsCancelRequestCS, {
    SpaceBookingIDs: { List: ["SB1"] }, CancelReason: "Plans changed", RequestType: "",
  });
});

test("cancel with a non-true confirm is a dry run", async () => {
  const site = fakeSite();
  const out = await createService(site.client).cancel(["SB1"], "", "true" as unknown as boolean);
  assert.equal(out.status, "preview");
  assert.equal(site.count(CANCEL), 0);
});

test("edit previews then sends the update exactly once", async () => {
  const previewSite = writeSite();
  const preview = await createService(previewSite.client).edit("SB1", { purpose: "Renamed" });
  assert.equal(preview.status, "preview");
  assert.equal((preview.current as any).Purpose, "Old purpose");
  assert.equal((preview.proposed as any).Purpose, "Renamed");
  assert.equal(previewSite.count(EDIT + "ActionMyBookingsUpdateCS"), 0);

  const site = writeSite();
  const done = await createService(site.client).edit("SB1", { purpose: "Renamed" }, true);
  assert.notEqual(done.status, "preview");
  assert.equal(site.count(EDIT + "ActionMyBookingsUpdateCS"), 1);
});

test("a task response previews then sends the action exactly once", async () => {
  for (const action of ["confirm", "reject"] as const) {
    const verb = action === "confirm" ? "Confirm" : "Cancel";
    const previewSite = writeSite();
    const preview = await createService(previewSite.client).respondToTask("A1", action, "My comment");
    assert.equal(preview.status, "preview");
    assert.equal(previewSite.count(TASK + `ActionMyTask${verb}CS`), 0);

    const site = writeSite();
    const done = await createService(site.client).respondToTask("A1", action, "My comment", true);
    assert.equal(done.status, "submitted");
    assert.equal(site.count(TASK + `ActionMyTask${verb}CS`), 1);
  }
});

test("a write that hits a session error is not retried", async () => {
  const site = fakeSite({
    [CANCEL]: () => ({ __raw: { exception: { name: "NotRegisteredException", message: "gone" } } }),
  });
  const service = createService(site.client);
  await assert.rejects(service.cancel(["SB1"], "", true), (err: unknown) =>
    err instanceof SessionError && /not retried/.test(err.message));
  assert.equal(site.count(CANCEL), 1);
});

test("a confirmed write that gets no answer is sent once and says to check before trying again", async () => {
  const site = fakeSite({
    [CANCEL]: () => { throw new TypeError("Failed to fetch"); },
  });
  const service = createService(site.client);
  await assert.rejects(service.cancel(["SB1"], "", true), (err: unknown) =>
    err instanceof FbsApiError && err.writeSent && /may or may not have gone through/.test(err.message) && !/try again\.? The/.test(err.message));
  assert.equal(site.count(CANCEL), 1);
});

test("a write FBS refused before applying it is not marked as possibly sent", async () => {
  const site = fakeSite({
    [CANCEL]: () => ({ __raw: { versionInfo: { hasApiVersionChanged: true, hasModuleVersionChanged: true } } }),
  });
  await assert.rejects(createService(site.client).cancel(["SB1"], "", true), (err: unknown) =>
    err instanceof FbsApiError && !err.writeSent);
});

test("a read that gets no answer keeps its own error", async () => {
  const site = fakeSite({
    [SCHEDULE]: () => { throw new TypeError("Failed to fetch"); },
  });
  await assert.rejects(createService(site.client).schedule(DATE, ["SP1"]), (err: unknown) =>
    err instanceof TypeError && !/gone through/.test(err.message));
});

test("the account is checked again right before the write request", async () => {
  const site = fakeSite();
  const service = createService(site.client);
  await service.session();
  await service.cancel(["SB1"], "", true);
  const order = site.calls.map((c) => c.endpoint);
  assert.equal(order[order.lastIndexOf(CANCEL) - 1], GET_USERNAME);
});

test("a write is refused when the account changed since the board signed in", async () => {
  let username = "jane.2024";
  const site = fakeSite({ [GET_USERNAME]: () => ({ Username: username }) });
  const service = createService(site.client);
  await service.session();
  username = "someone.else";
  await assert.rejects(service.cancel(["SB1"], "", true), /account in this browser changed/);
  assert.equal(site.count(CANCEL), 0);
});

test("a blank co-booker is refused before anything is sent", async () => {
  const site = fakeSite();
  const service = createService(site.client);
  await assert.rejects(service.book({ ...slot, ...BOOK, coBookers: ["bob", " "] }, true), /co-booker is blank/);
  assert.equal(site.calls.length, 0);
});

test("missing fields are reported in plain words, not as a crash", async () => {
  const service = createService(fakeSite().client);
  await assert.rejects(service.book({ ...slot, start: undefined as unknown as string }), /Start time must look like HH:MM/);
  await assert.rejects(service.cancel(undefined as unknown as string[]), /at least one booking/);
});

const FILTER_ENDPOINT = "BookingFlow/FacilitySearch/DataActionBuildings";
const HOUR = 3600_000;

/** Keeps the lists as text, the way localStorage does. */
function memoryStore(initial?: unknown) {
  let text = initial === undefined ? undefined : JSON.stringify(initial);
  const store: ListStore & { saves: number; saved: () => SavedLists } = {
    saves: 0,
    load: () => (text === undefined ? undefined : JSON.parse(text)),
    save(lists) { text = JSON.stringify(lists); store.saves++; },
    saved: () => JSON.parse(text!),
  };
  return store;
}

test("a second service on the same store answers rooms and filters without any request", async () => {
  const store = memoryStore();
  await createService(fakeSite().client, store).rooms({ date: DATE, type: "T1" });
  const site = fakeSite();
  const service = createService(site.client, store);
  assert.deepEqual((await service.rooms({ date: OTHER_DATE, type: "T1" })).rooms, [{ id: "SP1", name: "GSR 2-1" }]);
  assert.equal((await service.filters()).buildings.length, 2);
  assert.equal(site.calls.length, 0);
});

test("a list older than 24 hours is fetched again, but remembered still returns it", async (t) => {
  t.mock.timers.enable({ apis: ["Date"], now: Date.now() });
  const store = memoryStore();
  const first = createService(fakeSite().client, store);
  await first.rooms({ date: DATE, type: "T1" });
  const savedAt = first.remembered.rooms({ type: "T1" })!.at;
  t.mock.timers.tick(25 * HOUR);

  const site = fakeSite();
  const service = createService(site.client, store);
  assert.deepEqual(service.remembered.rooms({ type: "T1" }), { rooms: [{ id: "SP1", name: "GSR 2-1" }], at: savedAt });
  assert.equal(service.remembered.filters()!.filters.buildings.length, 2);
  assert.equal(site.calls.length, 0, "remembered sends nothing");
  await service.rooms({ date: DATE, type: "T1" });
  assert.equal(site.count(SEARCH), 1);
  assert.equal(site.count(FILTER_ENDPOINT), 1);
  assert.ok(service.remembered.rooms({ type: "T1" })!.at > savedAt);
});

test("a list older than 30 days is forgotten", async (t) => {
  t.mock.timers.enable({ apis: ["Date"], now: Date.now() });
  const store = memoryStore();
  await createService(fakeSite().client, store).rooms({ date: DATE, type: "T1" });
  t.mock.timers.tick(31 * 24 * HOUR);
  const service = createService(fakeSite().client, store);
  assert.equal(service.remembered.rooms({ type: "T1" }), undefined);
  assert.equal(service.remembered.filters(), undefined);
});

test("fresh skips the saved room list", async () => {
  const store = memoryStore();
  const site = fakeSite();
  const service = createService(site.client, store);
  await service.rooms({ date: DATE, type: "T1" });
  await service.rooms({ date: DATE, type: "T1", fresh: true });
  assert.equal(site.count(SEARCH), 2);
  assert.equal(site.count(FILTER_ENDPOINT), 1, "a filter list that is still fresh is not downloaded again");
  const later = fakeSite();
  await createService(later.client, store).rooms({ date: DATE, type: "T1", fresh: true });
  assert.equal(later.count(SEARCH), 1);
});

test("a search reuses a saved filter list that is still fresh", async () => {
  const store = memoryStore();
  await createService(fakeSite().client, store).filters();
  const site = fakeSite();
  await createService(site.client, store).rooms({ date: DATE, type: "T1" });
  assert.equal(site.count(SEARCH), 1);
  assert.equal(site.count(FILTER_ENDPOINT), 0);
});

test("the filter lists a search fetches are saved", async () => {
  const store = memoryStore();
  await createService(fakeSite().client, store).rooms({ date: DATE, type: "T1" });
  assert.deepEqual(Object.keys(store.saved().filters), [""]);
  assert.equal(store.saved().user, "jane.2024");
});

test("saved lists are dropped once a different user signs in", async () => {
  const store = memoryStore();
  await createService(fakeSite().client, store).rooms({ date: DATE, type: "T1" });
  const site = fakeSite({}, { username: "bob.2024" });
  const service = createService(site.client, store);
  assert.ok(service.remembered.rooms({ type: "T1" }), "kept until the new user is known");
  await service.session();
  assert.equal(service.remembered.rooms({ type: "T1" }), undefined);
  assert.equal(service.remembered.filters(), undefined);
  assert.deepEqual(store.saved(), { user: "bob.2024", rooms: {}, filters: {} });
  await service.rooms({ date: DATE, type: "T1" });
  assert.equal(site.count(SEARCH), 1);
  assert.equal(store.saved().user, "bob.2024");
});

test("saved lists with no user are adopted by the first user seen", async () => {
  const rooms = { value: [{ id: "SP9", name: "Kept room" }], at: Date.now() };
  const store = memoryStore({ user: "", rooms: { [JSON.stringify({ facilityType: "T1" })]: rooms }, filters: {} });
  const service = createService(fakeSite().client, store);
  await service.session();
  assert.deepEqual(service.remembered.rooms({ type: "T1" })!.rooms, rooms.value);
  assert.equal(store.saved().user, "jane.2024");
});

test("a store that is junk or throws does not break the service", async () => {
  for (const load of [() => "junk", () => ({ user: 5 }), () => ({ user: "x", rooms: { a: { value: 1, at: "no" } }, filters: [] }), () => { throw new Error("blocked"); }]) {
    const site = fakeSite();
    const service = createService(site.client, { load: load as ListStore["load"], save: () => { throw new Error("full"); } });
    assert.equal(service.remembered.rooms({ type: "T1" }), undefined);
    assert.equal((await service.rooms({ date: DATE, type: "T1" })).rooms.length, 1);
    assert.equal((await service.filters("B1")).buildings.length, 2);
  }
});

test("only the newest 12 lists of each kind are kept", async () => {
  const store = memoryStore();
  const site = fakeSite();
  const service = createService(site.client, store);
  for (let i = 0; i < 14; i++) await service.filters(`B${i}`);
  assert.equal(Object.keys(store.saved().filters).length, 12);
  assert.equal(service.remembered.filters("B0"), undefined);
  assert.ok(service.remembered.filters("B13"));
});

test("a search that FBS caps at 50 rooms reports its progress", async () => {
  const room = (id: string) => opt(id, id);
  const site = fakeSite({
    [SEARCH]: (body) => {
      const req = body.inputParameters.SearchRequest;
      const building = req.Buildings.List[0], level = req.Levels.List[0];
      const full = (!building) || (building === "B1" && !level);
      return { SearchResponse: ok({ List: full ? Array.from({ length: 50 }, (_, i) => room(`${building}-${level}-${i}`)) : [room(`${building}-${level}`)] }) };
    },
  });
  const seen: [number, number][] = [];
  const out = await createService(site.client).rooms({ date: DATE, type: "T1", onProgress: (d, n) => seen.push([d, n]) });
  assert.deepEqual(seen, [[0, 2], [1, 2], [2, 2]], "the split of one part into levels is not reported");
  assert.ok(out.rooms.length > 50);
});

test("a search that is not split reports nothing", async () => {
  const seen: unknown[] = [];
  await createService(fakeSite().client).rooms({ date: DATE, type: "T1", onProgress: (...a) => seen.push(a) });
  assert.deepEqual(seen, []);
});

test("a visible schedule runs before an operation that was queued earlier at normal", async () => {
  const site = fakeSite();
  const service = createService(site.client);
  let release!: () => void;
  const gate = new Promise<void>((r) => { release = r; });
  const hold = site.client.withSession(() => gate);
  const bookings = service.bookings();
  const schedule = service.schedule(DATE, ["SP1"], false, "visible");
  release();
  await Promise.all([hold, bookings, schedule]);
  const order = site.calls.map((c) => c.endpoint);
  assert.ok(order.indexOf(SCHEDULE) < order.indexOf(SEARCH_BOOKINGS), order.join(", "));
});

test("a booking preview jumps ahead of a long room search", async () => {
  const site = fakeSite();
  const service = createService(site.client);
  const rooms = service.rooms({ date: DATE, type: "T1", priority: "bulk" });
  const details = service.roomDetails("SP1");
  await Promise.all([rooms, details]);
  const order = site.calls.map((c) => c.endpoint);
  const detailsAt = order.indexOf("BookingFlow/FacilitySearch/ActionSpaceDetails");
  assert.ok(detailsAt < order.indexOf(SEARCH), order.join(", "));
});

test("leaving a map room discards its queued details and remaining week", async () => {
  const controller = new AbortController();
  const site = fakeSite({
    [SCHEDULE]: () => {
      controller.abort();
      return { BookingScheduleResponseCS: ok(GRID) };
    },
  });
  const service = createService(site.client);
  await service.session();
  const days = Array.from({ length: 7 }, (_, i) =>
    service.schedule(`2099-01-0${i + 1}`, ["SP1"], false, "visible", controller.signal));
  const results = await Promise.allSettled(days);
  assert.equal(results[0]?.status, "fulfilled");
  for (const result of results.slice(1)) {
    assert.ok(result.status === "rejected" && result.reason.name === "AbortError");
  }
  await assert.rejects(service.roomDetails("SP1", controller.signal), { name: "AbortError" });
  assert.equal(site.count(SCHEDULE), 1);
  assert.equal(site.count("BookingFlow/FacilitySearch/ActionSpaceDetails"), 0);
});

test("a co-booker search of several words finds them in any order", async () => {
  const COBOOKERS = "BookingFlow/BookingDetails/ActionGetCoBookerDetailsCS";
  // Made-up people. FBS finds the search as one piece of text, so "alex tan" alone would miss "TAN DEE ALEX".
  const people = [
    "ALEX KOH (alex.koh.2024@accountancy.example.edu)",
    "ALEX TAN BEE (alex.tan.2025@computing.example.edu)",
    "TAN DEE ALEX (alex.tan.2026@computing.example.edu)",
    "ALEX NG (alex.ng.2026@law.example.edu)",
  ];
  const site = fakeSite({
    [COBOOKERS]: (body) => {
      const sent = String(body.inputParameters.SearchValue).toLowerCase();
      const List = people.filter((p) => p.toLowerCase().includes(sent)).map((p, i) => ({ UserID: String(i), NameandEmail: p, BookingCredits: "0" }));
      return { GetCoBookerDetailsResponseCS: ok({ List }) };
    },
  });
  const out = await createService(site.client).coBookers({ ...slot, search: " Alex  TAN ", useType: "U1" });
  const sent = site.calls.filter((c) => c.endpoint.endsWith(COBOOKERS)).map((c) => c.body.inputParameters.SearchValue);
  assert.deepEqual(sent, ["alex"], "one request, for the longest word");
  assert.deepEqual(out.matches.map((m) => m.label.split(" (")[0]), ["ALEX KOH", "ALEX TAN BEE", "TAN DEE ALEX"]);

  await createService(site.client).coBookers({ ...slot, search: "alex.tan.2026@computing.example.edu", useType: "U1" });
  const last = site.calls.filter((c) => c.endpoint.endsWith(COBOOKERS)).at(-1)!;
  assert.equal(last.body.inputParameters.SearchValue, "alex.tan.2026@computing.example.edu");

  // Written the way FBS shows names, with a comma: the comma only separates words.
  const comma = await createService(site.client).coBookers({ ...slot, search: "tan, alex", useType: "U1" });
  assert.equal(site.calls.filter((c) => c.endpoint.endsWith(COBOOKERS)).at(-1)!.body.inputParameters.SearchValue, "alex");
  assert.deepEqual(comma.matches.map((m) => m.label.split(" (")[0]), ["ALEX KOH", "ALEX TAN BEE", "TAN DEE ALEX"]);
});

test("a co-booker search never sends FBS a single letter", async () => {
  const COBOOKERS = "BookingFlow/BookingDetails/ActionGetCoBookerDetailsCS";
  const site = fakeSite({ [COBOOKERS]: () => ({ GetCoBookerDetailsResponseCS: ok({ List: [] }) }) });
  const service = createService(site.client);
  await service.coBookers({ ...slot, search: "a,", useType: "U1" });
  await service.coBookers({ ...slot, search: "a b", useType: "U1" });
  const sent = site.calls.filter((c) => c.endpoint.endsWith(COBOOKERS)).map((c) => c.body.inputParameters.SearchValue);
  assert.deepEqual(sent, ["a,", "a b"], "as typed, each in one request");
});
