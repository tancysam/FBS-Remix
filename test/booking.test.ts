import assert from "node:assert/strict";
import { test } from "node:test";
import { FbsApiError, FbsClient, SessionError } from "../src/client.js";
import { cancelBookings, createBooking, editBooking, getBookingCoBookers, getBookingRoom, getFilters, getSchedule, listMyBookings, listTasks, respondToTask, resolveOption, searchFacilities } from "../src/fbs.js";
import { createService } from "../src/service.js";
import {
  CANCEL, CREATE, CREDITS, DATE, EDIT, GET_USERNAME, GRID, LOGIN_SSO, SCHEDULE, TASK,
  editModel, fakeSite, ok, opt, pendingTask, writeSite,
} from "./fake-site.js";

test("edit previews current/new values and fee without writing", async () => {
  const { client, calls, count } = writeSite();
  const preview = await editBooking(client, { bookingId: "SB1", purpose: "New purpose" });
  assert.equal(preview.status, "preview");
  assert.deepEqual(preview.current, editModel);
  assert.deepEqual(preview.proposed, { ...editModel, Purpose: "New purpose", ReasonForEditing: "" });
  assert.deepEqual(preview.edit_fees, { List: [opt("SB1", "1.50")] });
  assert.equal(count(EDIT + "ActionMyBookingsUpdateCS"), 0);
  const body = calls.find((c) => c.endpoint === EDIT + "DataActionFetchSpaceBookingValues")!.body;
  assert.deepEqual(body.screenData, { variables: { SpaceBookingID: "SB1" } });
  assert.equal(body.inputParameters, undefined);
  assert.deepEqual(calls.find((c) => c.endpoint === EDIT + "ActionMyBookingsGetCancelorEditFeeCS")!.body.inputParameters.MyBookingsGetCancelorEditFeeRequestCS,
    { SpaceBookingIDs: { List: ["SB1"] }, Type: "Zero" });
});

test("edit confirmation submits exact preserved record and verifies bookings", async () => {
  const { client, calls, count } = writeSite();
  await editBooking(client, { bookingId: "SB1", purpose: "New", reasonForEditing: "Changed plans", sendCalendarInvite: true, coBookers: [], confirm: true });
  assert.deepEqual(calls.find((c) => c.endpoint === EDIT + "ActionMyBookingsUpdateCS")!.body.inputParameters, {
    MyBookingUpdateRequestCS: { CalendarProcessModels: { List: [{ ...editModel, Purpose: "New", ReasonForEditing: "Changed plans", IsSendCalendarInvite: true }] } }, ClientToken: "TOK",
  });
  assert.equal(count("MyBookingFlow/BookingsList/ActionMyBookingsSearchPostCS"), 3);
});

test("edit checks changed times against schedule and rejects occupied slots", async () => {
  const { client, count } = writeSite();
  await assert.rejects(editBooking(client, { bookingId: "SB1", startTime: "15:00", endTime: "15:30", confirm: true }), /not free|available|booked/i);
  assert.equal(count(EDIT + "ActionMyBookingsUpdateCS"), 0);
});

test("edit updates same-room same-day times when the slot is free", async () => {
  const { client } = writeSite();
  const preview = await editBooking(client, { bookingId: "SB1", startTime: "14:30" });
  assert.deepEqual(preview.proposed, { ...editModel, ReasonForEditing: "", StartTime: "14:30",
    StartDateTimeText: `${DATE} 14:30`, EndDateTimeText: `${DATE} 15:00`,
    StartDateTime: `${DATE}T06:30:00.000Z`, EndDateTime: `${DATE}T07:00:00.000Z` });
});

type SessionStatus = {
  today: string; nowIndex: number; signedIn: boolean;
  username?: string; userType?: string; credits?: string; message?: string;
};
const sessionStatus = async (client: FbsClient): Promise<SessionStatus> =>
  (await createService(client).session()) as SessionStatus;

test("session status validates the backend identity with a live read", async () => {
  const { client, count } = fakeSite({
    [CREDITS]: () => ({ Out1: "12.50" }),
    [GET_USERNAME]: () => ({ Username: "jane" }),
    [LOGIN_SSO]: () => ({ LoginResponse: { Token: "CACHED", UserTypeText: "Student", AllowedMenus: "" } }),
  });
  const result = await sessionStatus(client);
  assert.equal(result.signedIn, true);
  assert.equal(result.username, "jane");
  assert.equal(result.credits, "12.50");
  assert.equal(count(GET_USERNAME), 1);
  assert.equal(count(LOGIN_SSO), 1);
  assert.equal(count(CREDITS), 1);
});

test("session status does not report a cached identity as signed in after cookie expiry", async () => {
  const { client } = fakeSite({}, { cookies: "" });
  const result = await sessionStatus(client);
  assert.equal(result.signedIn, false);
  assert.match(result.message!, /Not signed in to FBS/);
  assert.equal(result.username, undefined);
});

test("session status reports backend security rejection as signed out", async () => {
  const { client } = fakeSite({
    [CREDITS]: () => ({ __raw: {
      exception: { name: "NotRegisteredException", message: "Session expired" },
    } }),
  });
  const result = await sessionStatus(client);
  assert.equal(result.signedIn, false);
  assert.match(result.message!, /session expired or was rejected/);
});

test("session status reports missing identity as signed out and tolerates unrelated credit failures", async () => {
  const missing = fakeSite({ [GET_USERNAME]: () => ({ Username: "" }) });
  assert.equal((await sessionStatus(missing.client)).signedIn, false);
  const credits = fakeSite({
    [CREDITS]: () => { throw new Error("Credits temporarily unavailable"); },
  });
  const result = await sessionStatus(credits.client);
  assert.equal(result.signedIn, true);
  assert.equal(result.credits, "");
});

test("task listing returns tasks and handles empty lists", async () => {
  assert.deepEqual(await listTasks(writeSite().client), [pendingTask]);
  assert.deepEqual(await listTasks(writeSite({ [TASK + "ActionMyTaskSearchPostCS"]: () => ({ MyTaskSearchResponseCS: ok({ List: [] }) }) }).client), []);
});

for (const action of ["confirm", "reject"] as const) {
  const verb = action === "confirm" ? "Confirm" : "Cancel";
  test(`task ${action} previews without a write then sends the exact action record`, async () => {
    const { client, calls, count } = writeSite();
    assert.equal((await respondToTask(client, "A1", action, "My comment")).status, "preview");
    assert.equal(count(TASK + `ActionMyTask${verb}CS`), 0);
    await respondToTask(client, "A1", action, "My comment", true);
    assert.deepEqual(calls.find((c) => c.endpoint === TASK + `ActionMyTask${verb}CS`)!.body.inputParameters, {
      [`MyTask${verb}RequestCS`]: { Comments: "My comment", MyTaskActionList: { List: [{ ActivityID: "A1", SpaceBookingID: "SB1", ReferenceNo: "REF1" }] } }, ClientToken: "TOK",
    });
  });
}

for (const [endpoint, response, invoke] of [
  [EDIT + "ActionMyBookingsUpdateCS", "MyBookingUpdateResponseCS", (c: FbsClient) => editBooking(c, { bookingId: "SB1", confirm: true })],
  [TASK + "ActionMyTaskSearchPostCS", "MyTaskSearchResponseCS", (c: FbsClient) => listTasks(c)],
  [TASK + "ActionMyTaskConfirmCS", "MyTaskConfirmResponseCS", (c: FbsClient) => respondToTask(c, "A1", "confirm", "", true)],
  [TASK + "ActionMyTaskCancelCS", "MyTaskCancelResponseCS", (c: FbsClient) => respondToTask(c, "A1", "reject", "", true)],
] as const) {
  test(`${endpoint} surfaces FBS failures`, async () => {
    const { client } = writeSite({ [endpoint]: () => ({ [response]: { IsSuccess: false, ResultObject: "", ResultMessage: "FBS denied this operation" } }) });
    if (response === "MyBookingUpdateResponseCS") {
      const result = await invoke(client);
      assert.equal(result.status, "rejected");
      assert.equal(result.message, "FBS denied this operation");
    } else {
      await assert.rejects(invoke(client), /FBS denied this operation/);
    }
  });
}

test("a booking's co-bookers come from FBS's edit record, as My Bookings rows leave them out", async () => {
  const withBob = { ...editModel, CoBookersList: { List: [{ UserID: "9", NameandEmail: "TAN, BOB", BookingCredits: "0.0", IsSelected: false }] } };
  const { client, count } = writeSite({
    [EDIT + "DataActionFetchSpaceBookingValues"]: () => ({ EditResponseOut: ok({ CalendarProcessModels: { List: [withBob] } }) }),
  });
  assert.deepEqual(await getBookingCoBookers(client, "SB1"), ["TAN, BOB"]);
  assert.deepEqual(await createService(client).bookingCoBookers("SB1"), ["TAN, BOB"]);
  assert.equal(count(EDIT + "DataActionFetchSpaceBookingValues"), 2);
  assert.equal(count(EDIT + "ActionMyBookingsUpdateCS"), 0);
  assert.deepEqual(await getBookingCoBookers(writeSite().client, "SB1"), []);
});

test("a booking's room comes from FBS's edit record, once per booking", async () => {
  const { client, count } = writeSite();
  assert.equal(await getBookingRoom(client, "SB1"), "SP1");
  const service = createService(client);
  assert.equal(await service.bookingRoom("SB1"), "SP1");
  assert.equal(await service.bookingRoom("SB1"), "SP1");
  assert.equal(count(EDIT + "DataActionFetchSpaceBookingValues"), 2);
  assert.equal(count(EDIT + "ActionMyBookingsUpdateCS"), 0);
  const blank = writeSite({ [EDIT + "DataActionFetchSpaceBookingValues"]: () => ({ EditResponseOut: ok({ CalendarProcessModels: { List: [{ ...editModel, SpaceID: "" }] } }) }) });
  await assert.rejects(getBookingRoom(blank.client, "SB1"), /which room/);
});

test("the edit form's use types come from FBS's edit record, which also gives the room", async () => {
  const { client, count } = writeSite({
    [EDIT + "DataActionFetchSpaceBookingValues"]: () => ({ EditResponseOut: ok({
      CalendarProcessModels: { List: [editModel] },
      UseTypeList: { List: [opt("U1", "Project Discussion"), opt("U2", "Academic - Self Study")] },
    }) }),
  });
  const service = createService(client);
  assert.deepEqual(await service.bookingEditChoices("SB1"), {
    room: "SP1",
    use_type: "U1",
    use_types: [{ id: "U1", name: "Project Discussion" }, { id: "U2", name: "Academic - Self Study" }],
  });
  assert.equal(await service.bookingRoom("SB1"), "SP1");
  assert.equal(count(EDIT + "DataActionFetchSpaceBookingValues"), 1);
  assert.equal(count(EDIT + "ActionMyBookingsUpdateCS"), 0);
});

test("missing bookings, form records and tasks fail without writes", async () => {
  await assert.rejects(editBooking(writeSite().client, { bookingId: "missing" }), /not in your current bookings/);
  await assert.rejects(editBooking(writeSite({ [EDIT + "DataActionFetchSpaceBookingValues"]: () => ({ EditResponseOut: ok({ CalendarProcessModels: { List: [] } }) }) }).client, { bookingId: "SB1" }), /no single booking/);
  await assert.rejects(respondToTask(writeSite().client, "missing", "reject"), /not in your pending tasks/);
});

const SEARCH_BOOKINGS = "MyBookingFlow/BookingsList/ActionMyBookingsSearchPostCS";

test("edit verifies a replacement despite FBS's contradictory success response", async () => {
  for (const response of [
    { ResultCode: "SMUE00", ResultObject: "Booking Updated Successfully", IsSuccess: false, ResultMessage: "" },
    { ResultCode: "SMUE00", ResultObject: "", IsSuccess: false, ResultMessage: "" },
    { ResultCode: "", ResultObject: "Booking Updated Successfully", IsSuccess: false, ResultMessage: "" },
    { ResultCode: "", ResultObject: "", IsSuccess: false, ResultMessage: "" },
  ]) {
    const replacement = { ...editModel, SpaceBookingID: "SB2", BookingReferenceNo: "NEW-REF",
      EndTime: "14:30", Purpose: "New", Status: "Pending Confirmation" };
    const { client, count } = writeSite({
      [EDIT + "ActionMyBookingsUpdateCS"]: () => ({ MyBookingUpdateResponseCS: response }),
      [SEARCH_BOOKINGS]: (_b, n) => ({ MyBookingsSearchResponseCS: ok({
        CalendarProcessModels: { List: n <= 2 ? [editModel] : [
          { ...editModel, Status: "Cancelled" }, replacement,
        ] },
      }) }),
    });
    const result = await editBooking(client, {
      bookingId: "SB1", purpose: "New", endTime: "14:30", confirm: true,
    });
    assert.equal(result.status, "updated");
    assert.deepEqual(result.replaced_by, { booking_id: "SB2", reference: "NEW-REF" });
    assert.equal(count(EDIT + "ActionMyBookingsUpdateCS"), 1);
  }
});

test("an unchanged pre-existing booking cannot verify an edit as a replacement", async () => {
  const matching = { ...editModel, SpaceBookingID: "SB2", Purpose: "New", BookingReferenceNo: "EXISTING" };
  const { client } = writeSite({
    [SEARCH_BOOKINGS]: () => ({ MyBookingsSearchResponseCS: ok({
      CalendarProcessModels: { List: [editModel, matching] },
    }) }),
  });
  const result = await editBooking(client, { bookingId: "SB1", purpose: "New", confirm: true });
  assert.equal(result.status, "not_confirmed");
  assert.equal(result.replaced_by, undefined);
});

test("post-write lookup errors preserve rejections and leave accepted writes unconfirmed", async () => {
  for (const accepted of [false, true]) {
    const response = {
      IsSuccess: accepted,
      ResultMessage: accepted ? "" : "FBS rejected the update",
      ResultObject: "",
    };
    const endpoint = EDIT + "ActionMyBookingsUpdateCS";
    const { client, count } = writeSite({
      [endpoint]: () => ({ MyBookingUpdateResponseCS: response }),
      [SEARCH_BOOKINGS]: (_b, n) => {
        if (n > 2) throw new Error("Booking lookup unavailable");
        return { MyBookingsSearchResponseCS: ok({ CalendarProcessModels: { List: [editModel] } }) };
      },
    });
    const result = await editBooking(client, { bookingId: "SB1", purpose: "New", confirm: true });
    assert.equal(result.status, accepted ? "not_confirmed" : "rejected");
    assert.deepEqual(result.fbs_response, response);
    if (accepted) {
      assert.match(String(result.note), /verification failed: Booking lookup unavailable/);
    } else {
      assert.equal(result.message, "FBS rejected the update");
    }
    assert.equal(count(endpoint), 1);
  }
});

test("edit verification excludes cancelled bookings and mismatched facility or date", async () => {
  for (const difference of [
    { Status: "Cancelled" }, { SpaceID: "OTHER" }, { DateText: "2099-01-06" },
  ]) {
    const { client } = writeSite({
      [SEARCH_BOOKINGS]: (_b, n) => ({ MyBookingsSearchResponseCS: ok({
        CalendarProcessModels: { List: n === 1 ? [editModel] : [{ ...editModel, Purpose: "New", ...difference }] },
      }) }),
    });
    assert.equal((await editBooking(client, { bookingId: "SB1", purpose: "New", confirm: true })).status,
      "not_confirmed");
  }
});

// FBS's own edit page (MyBookingEdit) shows ResultObject, which is text, as an error whenever ResultCode is not "SMUE00".
test("an edit FBS refuses is reported as refused, in FBS's words", async () => {
  const reason = "Unable to create this booking due to following error: The specified booking of GSR 2-1 on 5 Jan, " +
    "Monday 14:00 - 15:30 is invalid due to following error: The specified booking time is being booked by another user.";
  for (const response of [
    { ResultCode: "SMUE01", IsSuccess: false, ResultMessage: "", ResultObject: reason },
    { ResultCode: "", IsSuccess: false, ResultMessage: "", ResultObject: reason },
    { ResultCode: "SMUE01", IsSuccess: true, ResultMessage: "", ResultObject: reason },
  ]) {
    const { client } = writeSite({ [EDIT + "ActionMyBookingsUpdateCS"]: () => ({ MyBookingUpdateResponseCS: response }) });
    const result = await editBooking(client, { bookingId: "SB1", purpose: "New", confirm: true });
    assert.equal(result.status, "rejected", JSON.stringify(response));
    assert.equal(result.message, reason);
  }
});

test("text FBS gives with SMUE00 is shown when the edit cannot be found afterwards", async () => {
  const { client } = writeSite({ [EDIT + "ActionMyBookingsUpdateCS"]: () => ({ MyBookingUpdateResponseCS: {
    ResultCode: "SMUE00", IsSuccess: false, ResultMessage: "", ResultObject: "Your booking is pending approval.",
  } }) });
  const result = await editBooking(client, { bookingId: "SB1", purpose: "New", confirm: true });
  assert.equal(result.status, "not_confirmed");
  assert.equal(result.message, "Your booking is pending approval.");
});

test("an edit the bookings list shows as made is updated, whatever FBS's reply said", async () => {
  const { client } = writeSite({
    [EDIT + "ActionMyBookingsUpdateCS"]: () => ({ MyBookingUpdateResponseCS: {
      ResultCode: "SMUE01", IsSuccess: false, ResultMessage: "", ResultObject: "Stale warning",
    } }),
    [SEARCH_BOOKINGS]: (_b, n) => ({ MyBookingsSearchResponseCS: ok({
      CalendarProcessModels: { List: [n === 1 ? editModel : { ...editModel, Purpose: "New" }] },
    }) }),
  });
  assert.equal((await editBooking(client, { bookingId: "SB1", purpose: "New", confirm: true })).status, "updated");
});

test("a blank false success response without a matching edit remains unconfirmed", async () => {
  const { client } = writeSite({
    [EDIT + "ActionMyBookingsUpdateCS"]: () => ({ MyBookingUpdateResponseCS: {
      ResultCode: "SMUE00", ResultObject: "Booking Updated Successfully", IsSuccess: false, ResultMessage: "",
    } }),
  });
  assert.equal((await editBooking(client, { bookingId: "SB1", confirm: true })).status, "not_confirmed");
});

test("edit verification distinguishes updated, stale and missing bookings", async () => {
  for (const [model, expected] of [
    [{ ...editModel, Purpose: "New", StartTime: "14:30" }, "updated"],
    [{ ...editModel, Purpose: "Old purpose", StartTime: "14:30" }, "not_confirmed"],
    [{ ...editModel, Purpose: "New" }, "not_confirmed"],
    [undefined, "not_confirmed"],
  ] as const) {
    const { client } = writeSite({
      [SEARCH_BOOKINGS]: (_b, n) => ({ MyBookingsSearchResponseCS: ok({
        CalendarProcessModels: { List: n === 1 ? [editModel] : model ? [model] : [] },
      }) }),
    });
    const result = await editBooking(client, {
      bookingId: "SB1", purpose: "New", startTime: "14:30", confirm: true,
    });
    assert.equal(result.status, expected);
  }
});

test("time edits allow shrinking and extending across the booking's own occupied cells", async () => {
  const grid = `<table id='tblCalendar'><tr><th>Time</th><th value='SP1'>Room</th></tr>
    <tr><td>14:00</td><td value='14.0' class='ConfirmedTD'></td></tr>
    <tr><td>14:30</td><td value='14.5' class='ConfirmedTD'></td></tr>
    <tr><td>15:00</td><td value='15.0'></td></tr>
    <tr><td>15:30</td><td value='15.5' class='ConfirmedTD'></td></tr></table>`;
  for (const times of [{ endTime: "15:30" }, { startTime: "14:30" }]) {
    const { client } = writeSite({
      "BookingFlow/BookingSchedule/ActionBookingScheduleCS": () => ({ BookingScheduleResponseCS: ok(grid) }),
    });
    assert.equal((await editBooking(client, { bookingId: "SB1", ...times })).status, "preview");
  }
  const { client, count } = writeSite({
    "BookingFlow/BookingSchedule/ActionBookingScheduleCS": () => ({ BookingScheduleResponseCS: ok(grid) }),
  });
  await assert.rejects(editBooking(client, { bookingId: "SB1", endTime: "16:00", confirm: true }),
    /not free|available|booked/i);
  assert.equal(count(EDIT + "ActionMyBookingsUpdateCS"), 0);
});
const slot = { date: DATE, spaceId: "SP1", startTime: "14:00", endTime: "15:00" };

test("a preview never submits a booking", async () => {
  const site = fakeSite();
  const out = await createBooking(site.client, {
    ...slot, purpose: "Project meeting", useType: "project", coBookers: ["bob@smu.edu.sg"], confirm: false,
  });
  assert.equal(out["status"], "preview");
  assert.equal(out["booked"], false);
  assert.equal(site.count(CREATE), 0);
  const would = (out["would_book"] as any[])[0];
  assert.equal(would.use_type, "Project Discussion");
  assert.equal(would.fee, "1.50");
  assert.deepEqual(would.co_bookers, ["Bob <bob@smu.edu.sg>"]);
});

test("missing details are reported instead of submitted, even with confirm", async () => {
  const site = fakeSite();
  const out = await createBooking(site.client, { ...slot, confirm: true });
  assert.equal(out["status"], "needs_input");
  assert.deepEqual(out["missing"], ["purpose", "use_type", "co_bookers (exactly 1 needed, 0 given)"]);
  assert.equal((out["options"] as any).co_bookers_required, 1);
  assert.equal(site.count(CREATE), 0);
});

test("academic use needs a course before anything is submitted, as on the FBS form", async () => {
  const details = "BookingFlow/BookingDetails/DataActionFetchDataFromBookingDetails";
  const site = fakeSite({
    [details]: () => ({
      BookingDetailsResponse: ok({
        CalendarProcessModels: { List: [{
          SpaceID: "SP1", SpaceName: "GSR 2-1", StartTime: "14:00", EndTime: "15:00", DateText: "2099-01-05 00:00:00",
          NoofCoBookerRequired: "0", CourseCodeList: { List: [opt("C1", "IS111")] },
        }] },
        UseTypeList: { List: [opt("U1", "Project Discussion"), opt("U9", "Academic")] },
        BookingUsageList: { List: [opt("G1", "Group work")] },
        AcademicID: "U9",
      }),
    }),
  });
  const book = (extra: object) => createBooking(site.client, { ...slot, purpose: "Class", confirm: true, ...extra });

  const without = await book({ useType: "U9" });
  assert.equal(without["status"], "needs_input");
  assert.deepEqual(without["missing"], ["course_code"]);
  assert.equal((without["options"] as any).academic_use_type, "U9");
  assert.equal(site.count(CREATE), 0);

  assert.equal((await book({ useType: "U9", courseCode: "C1" }))["booked"], true);
  assert.equal((await book({ useType: "U1" }))["booked"], true);
});

test("a confirmed booking sends the record the web app would send", async () => {
  const site = fakeSite();
  const out = await createBooking(site.client, {
    ...slot, purpose: "Project meeting", useType: "U1", coBookers: ["bob"], confirm: true,
  });
  assert.equal(out["status"], "booked");
  assert.equal((out["bookings"] as any[])[0].reference, "BK-1001");
  assert.equal(site.count(CREATE), 1);

  for (const call of site.calls) {
    assert.doesNotMatch(JSON.stringify(call.body), /InDataFetchStatus/);
  }
  const sent = site.calls.find((c) => c.endpoint === CREATE)!;
  assert.equal(sent.headers["X-CSRFToken"], "CSRF+1=");
  assert.equal(sent.body.inputParameters.ClientToken, "TOK");
  const rec = sent.body.inputParameters.ValidateAndCreateBookingRequestCS.CalendarProcessModels.List[0];
  assert.deepEqual(rec, {
    SpaceID: "SP1", SpaceName: "GSR 2-1",
    Date: "2099-01-05T00:00:00.000Z", StartDateTime: "2099-01-05T06:00:00.000Z", EndDateTime: "2099-01-05T07:00:00.000Z",
    StartTime: "14:00", EndTime: "15:00", BuildingID: "B1", LevelID: "L2",
    BookingFor: "77", BookingFee: "1.50", UseType: "U1", CourseCode: "", BookingUsage: "",
    Purpose: "Project meeting", IsSendCalendarInvite: false, ErrorMessage: "", EventID: "",
    IsRequiredApproval: false, BookingReferenceNo: "", NoofCoBookerRequired: "1",
    CoBookersList: { List: [{ UserID: "9", NameandEmail: "Bob <bob@smu.edu.sg>", BookingCredits: "12.5", IsSelected: true }] },
    Status: "", BuildingName: "Li Ka Shing Library", LevelName: "Level 2", BookingForName: "Jane",
    UseTypeName: "Project Discussion", CourseCodeName: "", BookingUsageName: "",
    DateText: "2099-01-05", StartDateTimeText: "2099-01-05 14:00", EndDateTimeText: "2099-01-05 15:00",
    EventCodeName: "", BookingForID: "", BookingForNameValue: "", ReasonForEditing: "",
    IsSpaceRequiredApproval: false, BookingType: "",
  });

  const credit = site.calls.find((c) => c.endpoint.endsWith("CreditValidationCS"))!;
  const selected = JSON.parse(credit.body.inputParameters.BookingScheduleRequestCS.SelectedValues);
  assert.deepEqual(selected, {
    SelectedDate: "2099-01-04T16:00:00.000Z",
    SelectedValues: [
      { SpaceID: "SP1", SpaceName: "GSR 2-1", SelectedTime: "14.0" },
      { SpaceID: "SP1", SpaceName: "GSR 2-1", SelectedTime: "14.5" },
    ],
  });
  const details = site.calls.find((c) => c.endpoint.endsWith("DataActionFetchDataFromBookingDetails"))!;
  assert.equal(details.body.screenData.variables.SelectedDate, DATE);
  assert.equal(details.body.clientVariables.ClientToken, "TOK");
});

test("a taken slot is refused before FBS is asked to book it", async () => {
  const site = fakeSite();
  await assert.rejects(
    createBooking(site.client, { ...slot, endTime: "15:30", purpose: "x", confirm: true }),
    /GSR 2-1 is booked at 15:00/,
  );
  assert.equal(site.count(CREATE), 0);
});

test("a credit problem stops the booking", async () => {
  const site = fakeSite({
    "BookingFlow/BookingSchedule/ActionBookingScheduleCreditValidationCS": () => ({
      BookingScheduleResponseCS: { ResultObject: "Insufficient booking credits", IsSuccess: true, ResultMessage: "" },
    }),
  });
  await assert.rejects(createBooking(site.client, { ...slot, purpose: "x", confirm: true }), /Insufficient booking credits/);
  assert.equal(site.count(CREATE), 0);
});

test("a schedule holding only a different room never books that room", async () => {
  const site = fakeSite({ [SCHEDULE]: () => ({ BookingScheduleResponseCS: ok(GRID.replace("SP1", "SP2")) }) });
  await assert.rejects(
    createBooking(site.client, { ...slot, purpose: "x", useType: "U1", coBookers: ["bob"], confirm: true }),
    /Facility SP1 is not in the schedule FBS returned/,
  );
  assert.equal(site.count(CREATE), 0);
});

const COBOOKERS = "BookingFlow/BookingDetails/ActionGetCoBookerDetailsCS";
const coBookerReply = (...people: string[]) => () => ({
  GetCoBookerDetailsResponseCS: ok({ List: people.map((p, i) => ({ UserID: String(i + 1), NameandEmail: p, BookingCredits: "0" })) }),
});

test("a co-booker is only someone who matches who was asked for", async () => {
  for (const [people, asked] of [
    [["Bob <bob@smu.edu.sg>"], "alice@smu.edu.sg"],
    [["Jim Bob <jimbob@smu.edu.sg>"], "bob@smu.edu.sg"],
    [["Bob <bob@smu.edu.sg>"], "carol"],
  ] as const) {
    const site = fakeSite({ [COBOOKERS]: coBookerReply(...people) });
    await assert.rejects(
      createBooking(site.client, { ...slot, purpose: "x", useType: "U1", coBookers: [asked], confirm: true }),
      /No eligible co-booker matches/,
    );
    assert.equal(site.count(CREATE), 0);
  }
});

test("a co-booker is found by full email, label, ID or a partial name that picks out one person", async () => {
  const people = ["Jim Bob <jimbob@smu.edu.sg>", "Bob Tan <bob@smu.edu.sg>"];
  for (const asked of ["BOB@smu.edu.sg", "Bob Tan <bob@smu.edu.sg>", "2", "bob tan"]) {
    const site = fakeSite({ [COBOOKERS]: coBookerReply(...people) });
    const out = await createBooking(site.client, { ...slot, purpose: "x", useType: "U1", coBookers: [asked], confirm: true });
    assert.equal(out["booked"], true, `asked for ${asked}`);
    const sent = JSON.stringify(site.callsTo(CREATE)[0]!.body.inputParameters);
    assert.ok(sent.includes('"UserID":"2"') && !sent.includes('"UserID":"1"'), `asked for ${asked}`);
  }
  const site = fakeSite({ [COBOOKERS]: coBookerReply(...people) });
  await assert.rejects(
    createBooking(site.client, { ...slot, purpose: "x", useType: "U1", coBookers: ["bob"], confirm: true }),
    /matches more than one co-booker/,
  );
  assert.equal(site.count(CREATE), 0);
});

const refused = { IsSuccess: false, ResultObject: "", ResultMessage: "Denied" };

test("a refused credit check or fee lookup stops the booking", async () => {
  for (const [endpoint, key] of [
    ["BookingFlow/BookingSchedule/ActionBookingScheduleCreditValidationCS", "BookingScheduleResponseCS"],
    ["BookingFlow/BookingDetails/ActionGetBookingFeeCS", "GetAmountResponseCS"],
  ] as const) {
    const site = fakeSite({ [endpoint]: () => ({ [key]: refused }) });
    await assert.rejects(
      createBooking(site.client, { ...slot, purpose: "x", useType: "U1", coBookers: ["bob"], confirm: true }),
      /FBS said: Denied/,
    );
    assert.equal(site.count(CREATE), 0, endpoint);
  }
});

test("a refused cancellation fee lookup stops the cancellation", async () => {
  const site = fakeSite({
    "MyBookingFlow/BookingsList/ActionMyBookingsGetCancelorEditFeeCS": () => ({ MyBookingsGetCancelorEditFeeResponseCS: refused }),
  });
  await assert.rejects(cancelBookings(site.client, ["SB1"], "", true), /FBS said: Denied/);
  assert.equal(site.count(CANCEL), 0);
});

test("FBS rejecting the booking is reported as not booked", async () => {
  const site = fakeSite({
    [CREATE]: (body) => ({
      ValidateAndCreateBookingResponseCS: {
        ResultObject: { CalendarProcessModels: { List: [{ ...body.inputParameters.ValidateAndCreateBookingRequestCS.CalendarProcessModels.List[0], ErrorMessage: "Daily limit reached" }] } },
        IsSuccess: false, ResultMessage: "",
      },
    }),
  });
  const out = await createBooking(site.client, { ...slot, purpose: "x", useType: "U1", coBookers: ["bob"], confirm: true });
  assert.equal(out["booked"], false);
  assert.deepEqual(out["errors"], ["Daily limit reached"]);
});

test("a booking is never re-sent when FBS says the request format is stale", async () => {
  const site = fakeSite({
    [CREATE]: () => ({ __raw: { versionInfo: { hasApiVersionChanged: true, hasModuleVersionChanged: true } } }),
  });
  await assert.rejects(
    createBooking(site.client, { ...slot, purpose: "x", useType: "U1", coBookers: ["bob"], confirm: true }),
    FbsApiError,
  );
  assert.equal(site.count(CREATE), 1);
});

test("an expired session surfaces as a session error", async () => {
  const site = fakeSite({
    "Common/InitializeUserSession/ActionGetUsername": () => ({ Username: "" }),
  });
  await assert.rejects(createBooking(site.client, { ...slot, purpose: "x", confirm: false }), SessionError);
});

test("search resolves filter names to IDs", async () => {
  const site = fakeSite();
  const rooms = await searchFacilities(site.client, { date: DATE, building: "li ka shing", facilityType: "Group Study Room" });
  assert.deepEqual(rooms, [{ id: "SP1", name: "GSR 2-1" }]);
  for (const call of site.calls) {
    assert.doesNotMatch(JSON.stringify(call.body), /InDataFetchStatus/);
  }
  const req = site.calls.find((c) => c.endpoint.endsWith("ActionSearchCS"))!.body.inputParameters.SearchRequest;
  assert.deepEqual(req.Buildings, { List: ["B1"] });
  assert.deepEqual(req.FacilityTypes, { List: ["T1"] });
  assert.equal(req.DateText, DATE);
  await assert.rejects(searchFacilities(site.client, { date: DATE }), /at least one/);
});

for (const [label, grid, included] of [
  ["fully free", GRID, true],
  ["pending overlap", GRID.replace("value='14.5'", "value='14.5' class='PendingApprovalTD'"), false],
  ["booked overlap", GRID.replace("value='14.5'", "value='14.5' class='ConfirmedTD'"), false],
  ["unavailable overlap", GRID.replace("value='14.5'", "value='14.5' class='UnAvailableTD'"), false],
  ["pending starts at window end", GRID.replace("ConfirmedTD", "PendingApprovalTD"), true],
  ["pending ends at window start", GRID.replace("<tr><td>14:00", "<tr><td>13:30</td><td value='13.5' class='PendingApprovalTD'></td></tr><tr><td>14:00"), true],
  ["missing half hour", GRID.replace("<tr><td>14:30</td><td value='14.5'></td></tr>", ""), false],
  ["empty slots", "<table id='tblCalendar'><tr><th>Time</th><th value='SP1'>GSR 2-1</th></tr></table>", false],
] as const) {
  test(`search checks complete schedule coverage: ${label}`, async () => {
    const site = fakeSite({
      "BookingFlow/BookingSchedule/ActionBookingScheduleCS": () => ({ BookingScheduleResponseCS: ok(grid) }),
    });
    const rooms = await searchFacilities(site.client, { ...slot, facilityType: "Group Study Room" });
    assert.deepEqual(rooms, included ? [{ id: "SP1", name: "GSR 2-1" }] : []);
  });
}

test("search with no candidates does not fetch a schedule", async () => {
  const site = fakeSite({
    "BookingFlow/FacilitySearch/ActionSearchCS": () => ({ SearchResponse: ok({ List: [] }) }),
  });
  assert.deepEqual(await searchFacilities(site.client, { ...slot, facilityType: "Group Study Room" }), []);
  assert.equal(site.count("BookingFlow/BookingSchedule/ActionBookingScheduleCS"), 0);
});

test("search surfaces schedule errors rather than returning unverified rooms", async () => {
  const site = fakeSite({
    "BookingFlow/BookingSchedule/ActionBookingScheduleCS": () => ({ BookingScheduleResponseCS: ok("invalid") }),
  });
  await assert.rejects(searchFacilities(site.client, { ...slot, facilityType: "Group Study Room" }), /no rooms/);
});

test("search rejects incomplete or invalid windows before network calls", async () => {
  for (const times of [
    { startTime: "14:00" }, { endTime: "15:00" },
    { startTime: "14:15", endTime: "15:00" }, { startTime: "15:00", endTime: "14:00" },
  ]) {
    const site = fakeSite();
    await assert.rejects(searchFacilities(site.client, { date: DATE, facilityType: "Group Study Room", ...times }), /both|half hour|later/);
    assert.equal(site.calls.length, 0);
  }
});

const SEARCH = "BookingFlow/FacilitySearch/ActionSearchCS";
const manyRooms = (start: number, count: number) => Array.from({ length: count }, (_, i) => opt(`SP${start + i}`, `Room ${start + i}`));

test("capped search splits by building, deduplicates, and preserves filters", async () => {
  const site = fakeSite({
    [SEARCH]: (body) => {
      const req = body.inputParameters.SearchRequest;
      assert.equal(req.DateText, DATE);
      assert.equal(req.FacilityTypes.List[0], "T1");
      return { SearchResponse: ok({ List: req.Buildings.List[0] === "B1" ? manyRooms(0, 30)
        : req.Buildings.List[0] === "B2" ? manyRooms(25, 30) : manyRooms(0, 50) }) };
    },
  });
  const rooms = await searchFacilities(site.client, { date: DATE, facilityType: "T1" });
  assert.equal(rooms.length, 55);
  assert.equal(new Set(rooms.map(r => r.id)).size, 55);
  assert.ok(rooms.some(r => r.id === "SP54"));
  assert.equal(site.count(SEARCH), 3);
});

test("capped building searches split by its levels", async () => {
  const site = fakeSite({
    "BookingFlow/FacilitySearch/DataActionLevels": () => ({ LevelsList: ok({ List: [opt("L1", "Level 1"), opt("L2", "Level 2")] }) }),
    [SEARCH]: (body) => {
      const req = body.inputParameters.SearchRequest;
      assert.equal(req.Buildings.List[0], "B1");
      const level = req.Levels.List[0];
      return { SearchResponse: ok({ List: level === "L1" ? manyRooms(0, 30) : level === "L2" ? manyRooms(30, 30) : manyRooms(0, 50) }) };
    },
  });
  assert.equal((await searchFacilities(site.client, { date: DATE, building: "B1", facilityType: "T1" })).length, 60);
});

test("capped building and level searches split by facility type", async () => {
  const site = fakeSite({
    "BookingFlow/FacilitySearch/DataActionFacilityTypes": () => ({ FacilityTypesList: ok({ List: [opt("T1", "Study"), opt("T2", "Meeting")] }) }),
    [SEARCH]: (body) => {
      const req = body.inputParameters.SearchRequest;
      assert.equal(req.Buildings.List[0], "B1");
      assert.equal(req.Levels.List[0], "L2");
      const type = req.FacilityTypes.List[0];
      return { SearchResponse: ok({ List: type === "T1" ? manyRooms(0, 30) : type === "T2" ? manyRooms(30, 30) : manyRooms(0, 50) }) };
    },
  });
  assert.equal((await searchFacilities(site.client, { date: DATE, building: "B1", level: "L2" })).length, 60);
});

test("an unsplittable capped search reports truncation instead of silent partial results", async () => {
  const site = fakeSite({ [SEARCH]: () => ({ SearchResponse: ok({ List: manyRooms(0, 50) }) }) });
  await assert.rejects(searchFacilities(site.client, { date: DATE, building: "B1", level: "L2", facilityType: "T1" }), /50-room limit/);
});

for (const levels of [[], [opt("", "All")]]) {
  test(`capped building search falls through unselectable levels (${levels.length})`, async () => {
    const site = fakeSite({
      "BookingFlow/FacilitySearch/DataActionLevels": () => ({ LevelsList: ok({ List: levels }) }),
      "BookingFlow/FacilitySearch/DataActionFacilityTypes": () => ({ FacilityTypesList: ok({ List: [opt("T1", "Study"), opt("T2", "Meeting")] }) }),
      [SEARCH]: (body) => {
        const req = body.inputParameters.SearchRequest;
        assert.equal(req.Buildings.List[0], "B1");
        assert.equal(req.Levels.List[0], "");
        const type = req.FacilityTypes.List[0];
        return { SearchResponse: ok({ List: type === "T1" ? manyRooms(0, 30) : type === "T2" ? manyRooms(30, 30) : manyRooms(0, 50) }) };
      },
    });
    assert.equal((await searchFacilities(site.client, { date: DATE, building: "B1" })).length, 60);
    assert.equal(site.count(SEARCH), 3);
  });
}

test("partition failures propagate instead of returning partial results", async () => {
  const site = fakeSite({ [SEARCH]: (body) => body.inputParameters.SearchRequest.Buildings.List[0]
    ? { SearchResponse: { IsSuccess: false, ResultMessage: "Search failed" } }
    : { SearchResponse: ok({ List: manyRooms(0, 50) }) } });
  await assert.rejects(searchFacilities(site.client, { date: DATE, facilityType: "T1" }), /Search failed/);
});

test("uncapped searches do not partition", async () => {
  const site = fakeSite({ [SEARCH]: () => ({ SearchResponse: ok({ List: manyRooms(0, 49) }) }) });
  assert.equal((await searchFacilities(site.client, { date: DATE, facilityType: "T1" })).length, 49);
  assert.equal(site.count(SEARCH), 1);
});

test("live-shaped replies with a false success flag and empty message parse filters, search and schedules", async () => {
  const liveReply = (ResultObject: unknown) => ({
    ResultCode: "", ResultObject, IsSuccess: false, ResultMessage: "", BriefDetails: "",
  });
  const options = { List: [opt("SP1", "GSR 2-1")] };
  const site = fakeSite({
    "BookingFlow/FacilitySearch/DataActionBuildings": () => ({ BuildingsList: liveReply(options) }),
    "BookingFlow/FacilitySearch/DataActionLevels": () => ({ LevelsList: liveReply(options) }),
    "BookingFlow/FacilitySearch/DataActionFacilityTypes": () => ({ FacilityTypesList: liveReply(options) }),
    "BookingFlow/FacilitySearch/DataActionCapacitys": () => ({ CapacityList: liveReply(options) }),
    "BookingFlow/FacilitySearch/DataActionEquipments": () => ({ EquipmentsList: liveReply(options) }),
    [SEARCH]: () => ({ SearchResponse: liveReply(options) }),
    "BookingFlow/BookingSchedule/ActionBookingScheduleCS": () => ({ BookingScheduleResponseCS: liveReply(GRID) }),
  });
  const expected = [{ id: "SP1", name: "GSR 2-1" }];
  assert.deepEqual(await getFilters(site.client), {
    buildings: expected, levels: expected, facilityTypes: expected, capacities: expected, equipment: expected,
  });
  assert.deepEqual(await searchFacilities(site.client, {
    date: DATE, facilityType: "SP1", startTime: "14:00", endTime: "15:00",
  }), expected);
  const rooms = await getSchedule(site.client, ["SP1"], DATE);
  assert.equal(rooms[0]!.spaceName, "GSR 2-1");
  assert.deepEqual(rooms[0]!.slots.map(s => ({ start: s.start, status: s.status })), [
    { start: "14:00", status: "free" },
    { start: "14:30", status: "free" },
    { start: "15:00", status: "booked" },
  ]);
});

test("resolveOption explains ambiguous and unknown names", () => {
  const options = [{ id: "1", name: "Seminar Room" }, { id: "2", name: "Project Room" }];
  assert.equal(resolveOption(options, "2", "type").name, "Project Room");
  assert.equal(resolveOption(options, "seminar", "type").id, "1");
  assert.throws(() => resolveOption(options, "room", "type"), /more than one type/);
  assert.throws(() => resolveOption(options, "lab", "type"), /Choices: Seminar Room, Project Room/);
});

test("cancelling previews first and only cancels on confirm", async () => {
  const CANCEL = "MyBookingFlow/BookingsList/ActionMyBookingsCancelCS";
  const site = fakeSite();
  const preview = await cancelBookings(site.client, ["SB1"], "", false);
  assert.equal(preview["cancelled"], false);
  assert.equal(site.count(CANCEL), 0);

  const site2 = fakeSite();
  const done = await cancelBookings(site2.client, ["SB1"], "Plans changed", true);
  assert.equal(done["cancelled"], true);
  assert.equal(site2.count(CANCEL), 1);
  await assert.rejects(cancelBookings(fakeSite().client, ["NOPE"], "", true), /not in your current bookings/);
});

test("a cancel counts only once My bookings no longer lists the booking", async () => {
  const confirmed = { SpaceBookingID: "SB1", SpaceName: "GSR 2-1", Status: "Confirmed" };
  const listing = (rows: unknown[]) => ({ MyBookingsSearchResponseCS: ok({ CalendarProcessModels: { List: rows } }) });

  const gone = await cancelBookings(fakeSite().client, ["SB1"], "", true);
  assert.equal(gone["status"], "cancelled");
  assert.equal(gone["verified"], true);

  const markedCancelled = fakeSite({ [SEARCH_BOOKINGS]: (_b, n) => listing([n === 1 ? confirmed : { ...confirmed, Status: "Cancelled" }]) });
  assert.equal((await cancelBookings(markedCancelled.client, ["SB1"], "", true))["status"], "cancelled");

  const stillThere = fakeSite({ [SEARCH_BOOKINGS]: () => listing([confirmed]) });
  const unconfirmed = await cancelBookings(stillThere.client, ["SB1"], "", true);
  assert.equal(unconfirmed["status"], "not_confirmed");
  assert.equal((unconfirmed["still_active"] as unknown[]).length, 1);

  const refusedSite = fakeSite({
    [SEARCH_BOOKINGS]: () => listing([confirmed]),
    // As FBS's own BookingsList page reads it: any text in ResultObject is why the cancel did not happen.
    [CANCEL]: () => ({ MyBookingsCancelResponseCS: ok({ List: ["", "Too late to cancel"] }) }),
  });
  const refusedReply = await cancelBookings(refusedSite.client, ["SB1"], "", true);
  assert.equal(refusedReply["status"], "rejected");
  assert.equal(refusedReply["message"], "Too late to cancel");

  const refusedByFlag = fakeSite({
    [SEARCH_BOOKINGS]: () => listing([confirmed]),
    [CANCEL]: () => ({ MyBookingsCancelResponseCS: { IsSuccess: false, ResultMessage: "Denied", ResultObject: { List: [] } } }),
  });
  assert.equal((await cancelBookings(refusedByFlag.client, ["SB1"], "", true))["status"], "rejected");
});

test("a cancel whose check afterwards fails is unchecked, not an error, and is not sent again", async () => {
  const site = fakeSite({
    [SEARCH_BOOKINGS]: (_b, n) => {
      if (n > 1) throw new Error("Booking lookup unavailable");
      return { MyBookingsSearchResponseCS: ok({ CalendarProcessModels: { List: [{ SpaceBookingID: "SB1", SpaceName: "GSR 2-1", Status: "Confirmed" }] } }) };
    },
  });
  const reply = await cancelBookings(site.client, ["SB1"], "", true);
  assert.equal(reply["status"], "not_confirmed");
  assert.equal(reply["verified"], false);
  assert.match(String(reply["note"]), /could not be checked/);
  assert.equal(site.count(CANCEL), 1);
});

test("My bookings says which bookings you only co-booked, and who made them", async () => {
  // Shaped like FBS's reply in Nov 2026: CoBookersList comes back empty, and on a "Self" booking
  // BookingForNameValue is whoever made it.
  const row = { SpaceBookingID: "SB1", SpaceName: "SOE/SCIS2 GSR 3-12", DateText: "2026-12-02 00:00", StartTime: "10:30", EndTime: "13:30",
    Status: "Confirmed", BookingFor: "0", BookingForName: "Self", BookingForID: "", CoBookersList: { List: [] } };
  const site = fakeSite({
    [SEARCH_BOOKINGS]: () => ({ MyBookingsSearchResponseCS: ok({ CalendarProcessModels: { List: [
      { ...row, BookingForNameValue: "TAN, ALEX", IsCoBooker: true },
      { ...row, SpaceBookingID: "SB2", BookingForNameValue: "LEE, SAM", IsCoBooker: false },
      { ...row, SpaceBookingID: "SB3", BookingForName: "Others", BookingForNameValue: "LIM, PAT", IsCoBooker: false },
    ] } }) }),
  });
  const out = await listMyBookings(site.client);
  assert.deepEqual(out.map((b) => [b["booking_id"], b["co_booker"], b["booked_by"]]), [
    ["SB1", true, "TAN, ALEX"],
    ["SB2", false, "LEE, SAM"],
    ["SB3", false, ""],
  ]);
});

test("invalid booking times fail before any network call", async () => {
  for (const [startTime, endTime] of [["14:15", "15:00"], ["14:00", "15:15"], ["15:00", "14:00"], ["14:00", "14:00"]] as const) {
    const site = fakeSite();
    await assert.rejects(createBooking(site.client, { ...slot, startTime, endTime, confirm: false }), /half hour|later/);
    assert.equal(site.calls.length, 0);
  }
});
