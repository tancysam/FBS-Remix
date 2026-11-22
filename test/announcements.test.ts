import assert from "node:assert/strict";
import { test } from "node:test";
import { createService } from "../src/service.js";
import { parseRichText, richPlainText, withoutTitle } from "../web/src/lib/richText.js";
import { fakeSite, ok } from "./fake-site.js";

const ANNOUNCEMENTS = "Common/Announcement/DataActionDataAction1";

test("announcements are read from the dashboard block, blanks dropped, and kept for a while", async () => {
  const site = fakeSite({
    [ANNOUNCEMENTS]: () => ({
      Out1: ok({
        List: [
          { Title: " Frozen Period for Teaching Facilities ", Announcement: "<p>No bookings from 1 to 5 Dec.</p>" },
          { Title: "", Announcement: "" },
        ],
      }),
    }),
  });
  const service = createService(site.client);
  const first = await service.announcements();
  assert.deepEqual(first.announcements, [{ title: "Frozen Period for Teaching Facilities", body: "<p>No bookings from 1 to 5 Dec.</p>" }]);
  await service.announcements();
  assert.equal(site.count(ANNOUNCEMENTS), 1);

  const [call] = site.callsTo(ANNOUNCEMENTS);
  assert.equal(call!.body.viewName, "Common.DashBoard");
  assert.deepEqual(call!.body.screenData.variables, { Announcement: false });
  assert.equal(call!.body.versionInfo.apiVersion, "FIJ_WBk_m0K+Kp+Qezt9lw");
});

test("no announcements is an empty list", async () => {
  const site = fakeSite({ [ANNOUNCEMENTS]: () => ({ Out1: ok({ List: [] }) }) });
  assert.deepEqual((await createService(site.client).announcements()).announcements, []);
});

test("an announcement keeps its paragraphs, lists, emphasis and web links", () => {
  const tree = parseRichText(
    '<h3>Frozen period</h3><p>From <b>1 Dec</b> to <i>5 Dec</i>.<br>See <a href="https://www.smu.edu.sg/x">the notice</a>.</p><ul><li>GSRs</li><li>SRs</li></ul>',
  );
  assert.deepEqual(tree, [
    { tag: "block", children: [{ tag: "strong", children: ["Frozen period"] }] },
    {
      tag: "block",
      children: [
        "From ",
        { tag: "strong", children: ["1 Dec"] },
        " to ",
        { tag: "em", children: ["5 Dec"] },
        ".",
        { tag: "br", children: [] },
        "See ",
        { tag: "a", href: "https://www.smu.edu.sg/x", children: ["the notice"] },
        ".",
      ],
    },
    { tag: "ul", children: [{ tag: "li", children: ["GSRs"] }, { tag: "li", children: ["SRs"] }] },
  ]);
});

test("scripts, images, styles, handlers and unsafe links never come through", () => {
  const tree = parseRichText(
    '<p onclick="steal()">Hi<script>alert(1)</script><img src=x onerror="alert(2)"><style>p{}</style>' +
      '<a href="javascript:alert(3)">bad</a> <a href=" JAVAscript:alert(4)">worse</a> <a href="data:text/html,x">data</a></p>' +
      "<iframe src=\"https://evil\"></iframe><svg><a href=\"https://x\">svg</a></svg>",
  );
  assert.deepEqual(tree, [{ tag: "block", children: ["Hi", "bad", " ", "worse", " ", "data"] }]);
  assert.doesNotMatch(JSON.stringify(tree), /alert|steal|onerror|onclick|evil|svg/);
});

test("relative links are read against the FBS site, and only web and mail links are kept", () => {
  const tree = parseRichText('<a href="Help.pdf">help</a><a href="mailto:fbs@smu.edu.sg">mail</a><a>none</a>');
  assert.deepEqual(tree, [
    { tag: "a", href: "https://fbsm.intranet.smu.edu.sg/FBSMobile_UI/Help.pdf", children: ["help"] },
    { tag: "a", href: "mailto:fbs@smu.edu.sg", children: ["mail"] },
    "none",
  ]);
});

test("HTML that was stored escaped is read once more, and plain text stays text", () => {
  assert.deepEqual(parseRichText("&lt;p&gt;Closed &lt;b&gt;today&lt;/b&gt;&lt;/p&gt;"), [
    { tag: "block", children: ["Closed ", { tag: "strong", children: ["today"] }] },
  ]);
  assert.deepEqual(parseRichText("Rooms close at 10 pm & reopen < 8 am"), ["Rooms close at 10 pm & reopen < 8 am"]);
  assert.deepEqual(parseRichText("<p>&nbsp;</p><div> </div>"), []);
});

test("the one-line preview joins blocks with spaces", () => {
  assert.equal(richPlainText(parseRichText("<p>Frozen</p><p>period</p><ul><li>a</li><li>b</li></ul>")), "Frozen period a b");
});

test("the copy of the title FBS puts at the top of a notice is left out", () => {
  const title = "Available Booking Period for Teaching Facilities";
  const body = (html: string) => richPlainText(withoutTitle(parseRichText(html), title));
  // Its own paragraph, underlined and bold, with a blank one after it.
  assert.equal(body("<p><u><b>Available Booking Period for Teaching Facilities</b></u></p><p>&nbsp;</p><p>Use of rooms.</p>"), "Use of rooms.");
  // The first line of a paragraph, with different case and a colon.
  assert.equal(body("<p><b>AVAILABLE booking period for teaching facilities:</b><br><br>Use of rooms.</p>"), "Use of rooms.");
  // Loose text before a line break.
  assert.equal(body("Available Booking Period for Teaching Facilities<br>Use of rooms."), "Use of rooms.");
  // A heading.
  assert.equal(body("<h3>Available Booking Period for Teaching Facilities</h3>Use of rooms."), "Use of rooms.");
  // Text that only starts the same way is kept whole.
  assert.equal(body("<p>Available Booking Period for Teaching Facilities ends on 10 Jan.</p>"), "Available Booking Period for Teaching Facilities ends on 10 Jan.");
  // Nothing but the title leaves nothing.
  assert.deepEqual(withoutTitle(parseRichText("<p><u>Available Booking Period for Teaching Facilities</u></p>"), title), []);
  // No title, nothing taken.
  assert.equal(richPlainText(withoutTitle(parseRichText("<p>Closed</p>"), "")), "Closed");
});
