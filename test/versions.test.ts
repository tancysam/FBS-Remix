import assert from "node:assert/strict";
import { test } from "node:test";
import {
  ApiVersions,
  BAKED_API_VERSIONS,
  extractApiVersions,
  scriptNameFor,
  type VersionCache,
} from "../src/versions.js";

test("extractApiVersions finds every kind of endpoint call", () => {
  const js = `
    return controller.callServerAction("SearchCS", "screenservices/FBSMobile_UI/BookingFlow/FacilitySearch/ActionSearchCS", "aaa+1", inputs);
    controller.callDataAction("DataActionBuildings", "screenservices/FBSMobile_UI/BookingFlow/FacilitySearch/DataActionBuildings", "bbb_2", fn);
    controller.callAggregateWithStartIndexAndClientVars("ScreenDataSetTimeList", "screenservices/FBSMobile_UI/BookingFlow/FacilitySearch/ScreenDataSetTimeList", "ccc", 1);`;
  assert.deepEqual(extractApiVersions(js), {
    "BookingFlow/FacilitySearch/ActionSearchCS": "aaa+1",
    "BookingFlow/FacilitySearch/DataActionBuildings": "bbb_2",
    "BookingFlow/FacilitySearch/ScreenDataSetTimeList": "ccc",
  });
});

test("scriptNameFor points at the screen's script", () => {
  assert.equal(
    scriptNameFor("BookingFlow/BookingDetails/ActionValidateAndCreateBookingCS"),
    "/FBSMobile_UI/scripts/FBSMobile_UI.BookingFlow.BookingDetails.mvc.js",
  );
});

test("ApiVersions loads the cached hashes from an injected store", () => {
  const endpoint = "BookingFlow/FacilitySearch/ActionSearchCS";
  let loads = 0;
  const versions = new ApiVersions(
    async () => assert.fail("a cached page must not re-read the scripts"),
    {
      load: () => { loads++; return { moduleVersion: "CACHED_MOD", versions: { [endpoint]: "cached+hash" } }; },
      save: () => assert.fail("nothing was refreshed"),
    },
  );
  assert.equal(loads, 1);
  assert.equal(versions.moduleVersion, "CACHED_MOD");
  assert.equal(versions.get(endpoint), "cached+hash");
  assert.equal(
    versions.get("Common/InitializeUserSession/ActionGetUsername"),
    BAKED_API_VERSIONS["Common/InitializeUserSession/ActionGetUsername"],
    "hashes the cache does not know still come from the baked list",
  );
});

test("ApiVersions saves refreshed hashes to an injected store", async () => {
  const endpoints = Object.keys(BAKED_API_VERSIONS);
  const calls = endpoints
    .map((e, i) => `controller.callServerAction("X", "screenservices/FBSMobile_UI/${e}", "fresh-${i}", {});`)
    .join("\n");
  const scripts = [...new Set(endpoints.map(scriptNameFor))];
  const urlVersions = Object.fromEntries(scripts.map((s) => [s, "?token"]));
  const saved: VersionCache[] = [];
  const versions = new ApiVersions(
    async (url) => url.endsWith("/moduleservices/moduleinfo")
      ? JSON.stringify({ manifest: { versionToken: "FRESH_MOD", urlVersions } })
      : calls,
    { load: () => undefined, save: (cache) => saved.push(cache) },
  );

  await versions.refresh();

  assert.equal(versions.moduleVersion, "FRESH_MOD");
  assert.equal(versions.get(endpoints[0]!), "fresh-0");
  assert.equal(saved.length, 1);
  assert.equal(saved[0]!.moduleVersion, "FRESH_MOD");
  assert.equal(saved[0]!.versions[endpoints[0]!], "fresh-0");
});
