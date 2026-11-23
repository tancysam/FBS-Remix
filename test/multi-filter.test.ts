import assert from "node:assert/strict";
import { test } from "node:test";
import { idList, idText, searchParts } from "../src/ids.js";
import { createService } from "../src/service.js";
import { DATE, OTHER_DATE, SEARCH, fakeSite, ok, opt } from "./fake-site.js";

/** A site with two buildings and three facility types, whose search answers with rooms named after what it was asked. */
function multiSite() {
  return fakeSite({
    "BookingFlow/FacilitySearch/DataActionFacilityTypes": () => ({
      FacilityTypesList: ok({ List: [opt("T1", "Group Study Room"), opt("T2", "Seminar Room"), opt("T3", "Classroom")] }),
    }),
    [SEARCH]: (body) => {
      const req = body.inputParameters.SearchRequest;
      const building = req.Buildings.List[0] || "any";
      const type = req.FacilityTypes.List[0] || "any";
      // SP-SHARED comes back for every search, so joining the answers must list it once.
      return { SearchResponse: ok({ List: [opt(`SP-${building}-${type}`, `${building} ${type}`), opt("SP-SHARED", "Shared room")] }) };
    },
  });
}

/** What each search sent, as [building, type]. */
const sent = (site: ReturnType<typeof fakeSite>) =>
  site.calls
    .filter((c) => c.endpoint === SEARCH)
    .map((c) => {
      const req = c.body.inputParameters.SearchRequest;
      return [req.Buildings.List, req.FacilityTypes.List];
    });

test("a filter list is read from IDs separated by commas, in order, without blanks or repeats", () => {
  assert.deepEqual(idList(undefined), []);
  assert.deepEqual(idList(""), []);
  assert.deepEqual(idList("T2, T1,,T2"), ["T2", "T1"]);
  assert.equal(idText([]), undefined);
  assert.equal(idText(["T2", "T1", "T2", ""]), "T2,T1");
});

test("several buildings and types make one part per pair, and none make one part with neither", () => {
  assert.deepEqual(
    searchParts({ building: "B1,B2", type: "T1,T2", level: "L2" }).map((p) => [p.building, p.type, p.level]),
    [["B1", "T1", "L2"], ["B1", "T2", "L2"], ["B2", "T1", "L2"], ["B2", "T2", "L2"]],
  );
  assert.deepEqual(searchParts({ type: "T1" }).map((p) => [p.building, p.type]), [["", "T1"]]);
  assert.deepEqual(searchParts({}).map((p) => [p.building, p.type]), [["", ""]]);
});

test("several facility types are searched one at a time, as FBS's own page sends them, and joined", async () => {
  const site = multiSite();
  const { rooms } = await createService(site.client).rooms({ date: DATE, type: "T2,T1" });
  // Each request carries exactly one type, as the FBSM search page builds it.
  assert.deepEqual(sent(site), [[[""], ["T2"]], [[""], ["T1"]]]);
  assert.deepEqual(rooms.map((r) => r.id), ["SP-any-T2", "SP-SHARED", "SP-any-T1"]);
});

test("several buildings and types search every pair", async () => {
  const site = multiSite();
  const { rooms } = await createService(site.client).rooms({ date: DATE, building: "B1,B2", type: "T1,T3" });
  assert.deepEqual(sent(site), [
    [["B1"], ["T1"]],
    [["B1"], ["T3"]],
    [["B2"], ["T1"]],
    [["B2"], ["T3"]],
  ]);
  assert.deepEqual(rooms.map((r) => r.id), ["SP-B1-T1", "SP-SHARED", "SP-B1-T3", "SP-B2-T1", "SP-B2-T3"]);
});

test("each pair's list is kept, so adding a type searches only the new one", async () => {
  const site = multiSite();
  const service = createService(site.client);
  await service.rooms({ date: DATE, type: "T1" });
  await service.rooms({ date: OTHER_DATE, type: "T1,T2" });
  assert.deepEqual(sent(site), [[[""], ["T1"]], [[""], ["T2"]]]);
  // Taking one away again needs nothing new.
  await service.rooms({ date: DATE, type: "T2" });
  assert.equal(site.count(SEARCH), 2);
  // Fresh asks again for every part.
  await service.rooms({ date: DATE, type: "T1,T2", fresh: true });
  assert.equal(site.count(SEARCH), 4);
});

test("remembered answers only once every part is kept", async () => {
  const service = createService(multiSite().client);
  await service.rooms({ date: DATE, type: "T1" });
  assert.equal(service.remembered.rooms({ type: "T1,T2" }), undefined);
  await service.rooms({ date: DATE, type: "T2" });
  assert.deepEqual(service.remembered.rooms({ type: "T1,T2" })?.rooms.map((r) => r.id), ["SP-any-T1", "SP-SHARED", "SP-any-T2"]);
});

test("a search of several parts reports how many of the parts left are done", async () => {
  const service = createService(multiSite().client);
  await service.rooms({ date: DATE, type: "T1" });
  const seen: [number, number][] = [];
  await service.rooms({ date: DATE, type: "T1,T2,T3", onProgress: (done, total) => seen.push([done, total]) });
  assert.deepEqual(seen, [[0, 2], [1, 2], [2, 2]]);
});

test("a level with several buildings is looked up in each building's own list", async () => {
  const site = multiSite();
  await createService(site.client).rooms({ date: DATE, building: "B1,B2", level: "L2", type: "T1" });
  const levels = site.calls.filter((c) => c.endpoint === SEARCH).map((c) => c.body.inputParameters.SearchRequest.Levels.List);
  assert.deepEqual(levels, [["L2"], ["L2"]]);
});
