import { FbsClient, type SavedSignIn } from "../src/client.js";

export const DATE = "2099-01-05";
export const OTHER_DATE = "2099-01-06";
export const SIGNED_IN_COOKIE = "nr1Users=x; nr2Users=crf%3dCSRF%2b1%3d%3buid%3d5";

export const GRID = `<table id='tblCalendar'><tr><th>Time</th><th value='SP1'>GSR 2-1</th></tr>
<tr><td>14:00</td><td value='14.0'></td></tr>
<tr><td>14:30</td><td value='14.5'></td></tr>
<tr><td>15:00</td><td value='15.0' class='ConfirmedTD'></td></tr></table>`;

export const opt = (id: string, name: string) => ({ ObjectID: id, ObjectName: name });
export const ok = (ResultObject: unknown) => ({ ResultCode: "200", ResultObject, IsSuccess: true, ResultMessage: "" });

export const CREATE = "BookingFlow/BookingDetails/ActionValidateAndCreateBookingCS";
export const EDIT = "MyBookingFlow/MyBookingEdit/";
export const TASK = "TaskListFlow/TaskListDetails/";
export const CANCEL = "MyBookingFlow/BookingsList/ActionMyBookingsCancelCS";
export const SEARCH = "BookingFlow/FacilitySearch/ActionSearchCS";
export const SEARCH_BOOKINGS = "MyBookingFlow/BookingsList/ActionMyBookingsSearchPostCS";
export const SCHEDULE = "BookingFlow/BookingSchedule/ActionBookingScheduleCS";
export const CREDITS = "Common/Profile/DataActionFetchCredits";
export const GET_USERNAME = "Common/InitializeUserSession/ActionGetUsername";
export const LOGIN_SSO = "Common/InitializeUserSession/ActionLoginSSO";

export interface Call {
  endpoint: string;
  url: string;
  body: any;
  headers: Record<string, string>;
  init: RequestInit;
}

export interface FakeSiteOptions {
  /** The cookie string the client reads before every request. */
  cookies?: string;
  /** The backend token ActionLoginSSO hands out. */
  token?: string;
  username?: string;
  /** What FBS's own page has saved, read again each time. */
  savedSignIn?: () => SavedSignIn | undefined;
}

/** A stand-in for the FBSM site. `overrides` replaces the reply for chosen endpoints. */
export function fakeSite(
  overrides: Record<string, (body: any, n: number) => unknown> = {},
  options: FakeSiteOptions = {},
) {
  const calls: Call[] = [];
  const counts: Record<string, number> = {};
  const model = {
    SpaceID: "SP1",
    SpaceName: "GSR 2-1",
    Date: "2099-01-05T00:00:00",
    StartDateTime: "2099-01-05T06:00:00",
    EndDateTime: "2099-01-05T07:00:00",
    StartTime: "14:00",
    EndTime: "15:00",
    DateText: "2099-01-05 00:00:00",
    BuildingID: "B1",
    LevelID: "L2",
    BookingFor: "77",
    BookingFee: "0",
    UseType: "",
    NoofCoBookerRequired: "1",
    OperatingHoursStart: "1",
    StartTimeList: { List: ["14:00"] },
  };
  const replies: Record<string, (body: any, n: number) => unknown> = {
    [GET_USERNAME]: () => ({ Username: options.username ?? "jane.2024" }),
    [LOGIN_SSO]: () => ({
      LoginResponse: { Token: options.token ?? "TOK", UserTypeText: "Student", AllowedMenus: "", ErrorMessage: "" },
    }),
    [CREDITS]: () => ({ Out1: "60.00" }),
    "BookingFlow/FacilitySearch/DataActionBuildings": () => ({ BuildingsList: ok({ List: [opt("B1", "Li Ka Shing Library"), opt("B2", "School of Law")] }) }),
    "BookingFlow/FacilitySearch/DataActionLevels": () => ({ LevelsList: ok({ List: [opt("L2", "Level 2")] }) }),
    "BookingFlow/FacilitySearch/DataActionFacilityTypes": () => ({ FacilityTypesList: ok({ List: [opt("T1", "Group Study Room")] }) }),
    "BookingFlow/FacilitySearch/DataActionCapacitys": () => ({ CapacityList: ok({ List: [] }) }),
    "BookingFlow/FacilitySearch/DataActionEquipments": () => ({ EquipmentsList: ok({ List: [] }) }),
    [SEARCH]: () => ({ SearchResponse: ok({ List: [opt("SP1", "GSR 2-1")] }) }),
    "BookingFlow/FacilitySearch/ActionSpaceDetails": () => ({
      SpaceDetailsResponseCS: ok({ ObjectName: "GSR 2-1", Building: "Li Ka Shing Library", SpaceType: "Group Study Room", Capacity: "6" }),
    }),
    [SCHEDULE]: () => ({ BookingScheduleResponseCS: ok(GRID) }),
    "BookingFlow/BookingSchedule/ActionBookingScheduleCreditValidationCS": () => ({ BookingScheduleResponseCS: ok("") }),
    "BookingFlow/BookingDetails/DataActionFetchDataFromBookingDetails": () => ({
      BookingDetailsResponse: ok({
        CalendarProcessModels: { List: [model] },
        UseTypeList: { List: [opt("U1", "Project Discussion"), opt("U2", "Co-Curricular")] },
        BookingUsageList: { List: [] },
        BuildingList: { List: [opt("B1", "Li Ka Shing Library")] },
        FloorsList: { List: [opt("L2", "Level 2")] },
        BookingForList: { List: [opt("77", "Jane")] },
      }),
    }),
    "BookingFlow/BookingDetails/ActionGetCoBookerDetailsCS": () => ({
      GetCoBookerDetailsResponseCS: ok({ List: [{ UserID: "9", NameandEmail: "Bob <bob@smu.edu.sg>", BookingCredits: "12.5", IsSelected: false }] }),
    }),
    "BookingFlow/BookingDetails/ActionGetBookingFeeCS": () => ({ GetAmountResponseCS: ok("1.50") }),
    [CREATE]: (body) => ({
      ValidateAndCreateBookingResponseCS: ok({
        CalendarProcessModels: {
          List: body.inputParameters.ValidateAndCreateBookingRequestCS.CalendarProcessModels.List.map((m: any) => ({
            ...m,
            BookingReferenceNo: "BK-1001",
            Status: "Confirmed",
          })),
        },
      }),
    }),
    [SEARCH_BOOKINGS]: (_b, n) => ({
      MyBookingsSearchResponseCS: ok({
        CalendarProcessModels: { List: n === 1 ? [{ SpaceBookingID: "SB1", SpaceName: "GSR 2-1", Status: "Confirmed" }] : [] },
      }),
    }),
    "MyBookingFlow/BookingsList/ActionMyBookingsGetCancelorEditFeeCS": () => ({ MyBookingsGetCancelorEditFeeResponseCS: ok({ List: [] }) }),
    // FBS's own page treats any text here as a reason the cancel failed, so a clean cancel has none.
    [CANCEL]: () => ({ MyBookingsCancelResponseCS: ok({ List: [] }) }),
    ...overrides,
  };

  let cookie = options.cookies ?? SIGNED_IN_COOKIE;

  const fetchImpl = (async (url: string | URL, init?: RequestInit) => {
    const target = String(url);
    const endpoint = target.split("screenservices/FBSMobile_UI/")[1] ?? target;
    const body = typeof init?.body === "string" ? JSON.parse(init.body) : undefined;
    counts[endpoint] = (counts[endpoint] ?? 0) + 1;
    calls.push({ endpoint, url: target, body, headers: (init?.headers ?? {}) as Record<string, string>, init: init ?? {} });
    const reply = replies[endpoint];
    if (!reply) return new Response("Request Rejected", { status: 200 });
    const out = reply(body, counts[endpoint]!) as any;
    if (out instanceof Response) return out;
    const envelope = out?.__raw ?? { versionInfo: { hasModuleVersionChanged: false, hasApiVersionChanged: false }, data: out };
    return new Response(JSON.stringify(envelope), { status: 200 });
  }) as unknown as typeof fetch;

  return {
    client: new FbsClient({ cookies: () => cookie, fetch: fetchImpl, minGapMs: 0, savedSignIn: options.savedSignIn }),
    calls,
    count: (e: string) => counts[e] ?? 0,
    callsTo: (e: string) => calls.filter((c) => c.endpoint === e),
    setCookies: (next: string) => { cookie = next; },
  };
}

export const editModel = { SpaceBookingID: "SB1", SpaceID: "SP1", Purpose: "Old purpose", UseType: "U1",
  UseTypeName: "Project Discussion", StartTime: "14:00", EndTime: "15:00", DateText: DATE,
  StartDateTimeText: `${DATE} 14:00`, EndDateTimeText: `${DATE} 15:00`,
  NoofCoBookerRequired: "0", CoBookersList: { List: [] }, Status: "Confirmed" };
export const pendingTask = { ActivityID: "A1", AttachedObjectID: "SB1", ReferenceNo: "REF1", Status: "Pending" };

export function writeSite(overrides: Record<string, (body: any, n: number) => unknown> = {}, options: FakeSiteOptions = {}) {
  return fakeSite({
    [EDIT + "DataActionFetchSpaceBookingValues"]: () => ({ EditResponseOut: ok({
      CalendarProcessModels: { List: [editModel] }, UseTypeList: { List: [opt("U1", "Project Discussion")] },
    }) }),
    [EDIT + "ActionMyBookingsGetCancelorEditFeeCS"]: () => ({ MyBookingsGetCancelorEditFeeResponseCS: ok({ List: [opt("SB1", "1.50")] }) }),
    // A success as FBS sends it: its own edit page treats any ResultCode other than SMUE00 as an error.
    [EDIT + "ActionMyBookingsUpdateCS"]: () => ({ MyBookingUpdateResponseCS: {
      ResultCode: "SMUE00", ResultObject: "Booking Updated Successfully", IsSuccess: true, ResultMessage: "",
    } }),
    [TASK + "ActionMyTaskSearchPostCS"]: () => ({ MyTaskSearchResponseCS: ok({ List: [pendingTask] }) }),
    [TASK + "ActionMyTaskConfirmCS"]: () => ({ MyTaskConfirmResponseCS: { ReferenceNo: "REF1", Message: "Accepted", BriefDetails: "" } }),
    [TASK + "ActionMyTaskCancelCS"]: () => ({ MyTaskCancelResponseCS: { ReferenceNo: "REF1", Message: "Rejected", BriefDetails: "" } }),
    ...overrides,
  }, options);
}
