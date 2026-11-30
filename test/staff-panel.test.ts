import assert from "node:assert/strict";
import { register } from "node:module";
import { test } from "node:test";
import { Window } from "happy-dom";

// The booking panel, the week view's cap and My bookings as they are drawn for a staff account and for a student:
// what the helpers in lib/account.ts decide has to reach the screen, and the staff parts must not ask FBS anything new.

// Match Vite's raw SVG import when loading the real UI kit in Node.
register(`data:text/javascript,${encodeURIComponent(`
  import { readFileSync } from 'node:fs';
  export function load(url, context, nextLoad) {
    if (url.endsWith('.svg?raw')) {
      return { format: 'module', source: 'export default ' + JSON.stringify(readFileSync(new URL(url), 'utf8')), shortCircuit: true };
    }
    return nextLoad(url, context);
  }
`)}`, import.meta.url);
const win = new Window();
for (const key of ["window", "document", "navigator", "localStorage", "HTMLElement", "Element", "Node", "Document", "ShadowRoot", "MutationObserver", "ResizeObserver", "CustomEvent", "Event", "KeyboardEvent", "PointerEvent", "HTMLButtonElement", "HTMLInputElement", "HTMLSlotElement"]) {
  Object.defineProperty(globalThis, key, { configurable: true, value: key === "window" ? win : (win as any)[key] });
}
Object.assign(globalThis, {
  getComputedStyle: win.getComputedStyle.bind(win),
  requestAnimationFrame: win.requestAnimationFrame.bind(win),
  cancelAnimationFrame: win.cancelAnimationFrame.bind(win),
  matchMedia: win.matchMedia.bind(win),
  IS_REACT_ACT_ENVIRONMENT: true,
});

const React = await import("react");
Object.assign(globalThis, { React });
const { createElement: h, act } = React;
const { createRoot } = await import("react-dom/client");
const { ChakraProvider, createSystem, defaultBaseConfig } = await import("@chakra-ui/react");
const { QueryClient, QueryClientProvider } = await import("@tanstack/react-query");
const { api, keys } = await import("../web/src/lib/api");
const { BookingPanel } = await import("../web/src/features/booking/BookingPanel");
const { PlanPanel } = await import("../web/src/features/booking/PlanPanel");
const { BookingCard } = await import("../web/src/features/bookings/BookingCard");
const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

type Account = { userType: string; credits: string };
const session = (account: Account) => ({ today: "2026-11-30", nowIndex: 0, signedIn: true, username: "someone", ...account });

/** Draws `node` with a session already checked, as `App` has it by the time any of these parts show. */
async function draw(account: Account, node: () => React.ReactNode, check: (host: HTMLElement) => void | Promise<void>) {
  const original = { session: api.session, book: api.book, bookings: api.bookings };
  let sessionChecks = 0;
  api.session = async () => { sessionChecks += 1; return session(account); };
  api.bookings = async () => ({ bookings: [] });
  // FBS's dry run for a room with a fee of 120.75, as it came back for the staff member who could not book.
  api.book = async () => ({
    status: "preview", booked: false,
    would_book: [{ facility: "SMUC Active Learning Classroom 3-2", date: "2026-12-01", start: "16:30", end: "18:00", purpose: "Team sync", use_type: "Meeting", fee: "120.750000000000000", co_bookers: [], needs_approval: false }],
    options: { use_types: [{ id: "U1", name: "Meeting" }], booking_usages: [], course_codes: [], events: [], academic_use_type: "", co_bookers_required: 0, needs_approval: false },
  }) as never;
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity } } });
  // Checked five minutes ago, so anything that subscribes to the session the way `useSession` does asks FBS again.
  client.setQueryData(keys.session, session(account), { updatedAt: Date.now() - 5 * 60_000 });
  const host = document.createElement("div");
  document.body.append(host);
  const root = createRoot(host);
  try {
    await act(async () => {
      root.render(h(ChakraProvider, { value: createSystem(defaultBaseConfig, { preflight: false }) }, h(QueryClientProvider, { client }, node())));
    });
    // The dry run waits 350 ms after the last change before it is sent, and picking the only use type is a change.
    for (let waited = 0; waited < 3000; waited += 200) {
      await act(async () => { await pause(200); });
      if (waited >= 400 && !/Checking…/.test(host.textContent!)) break;
    }
    await check(host);
    return { sessionChecks };
  } finally {
    await act(async () => root.unmount());
    host.remove();
    client.clear();
    Object.assign(api, original);
  }
}

const panel = () => h(BookingPanel, {
  fields: { purpose: "Team sync", useType: "U1", bookingUsage: "", courseCode: "", people: [], invite: false },
  onFields: () => {},
  selection: { roomId: "SP1", roomName: "SMUC Active Learning Classroom 3-2", from: 33, to: 36 },
  date: "2026-12-01",
  today: "2026-11-30",
  bounds: { from: 33, to: 45 },
  onChange: () => {},
  onBooked: () => {},
  onClose: () => {},
  mode: "docked",
});
const review = (host: HTMLElement) => [...host.querySelectorAll("button")].find((b) => b.textContent === "Review booking")!;

test("a staff account with no e-credits can go on to review a booking that has a fee, shown in dollars", async () => {
  await draw({ userType: "Staff", credits: "0" }, panel, (host) => {
    assert.equal(review(host).disabled, false, "Review must not be held back for staff");
    assert.match(host.textContent!, /\$120\.75/);
    assert.doesNotMatch(host.textContent!, /credits/);
  });
});

test("a student with too few e-credits is still stopped before review, with the fee in credits", async () => {
  await draw({ userType: "Student", credits: "0" }, panel, (host) => {
    assert.equal(review(host).disabled, true);
    assert.match(host.textContent!, /120\.75 credits/);
    assert.match(host.textContent!, /You have 0\.00 credits, which is not enough for this booking/);
  });
});

const plan = () => h(PlanPanel, {
  legs: [
    { roomId: "SP1", roomName: "SMUC Active Learning Classroom 3-2", from: 33, to: 36 },
    { roomId: "SP2", roomName: "SMUC Active Learning Classroom 3-3", from: 36, to: 39 },
  ],
  date: "2026-12-01",
  today: "2026-11-30",
  onBooked: () => {},
  onClose: () => {},
  onFindRoom: () => {},
  mode: "docked",
});
const reviewAll = (host: HTMLElement) => [...host.querySelectorAll("button")].find((b) => b.textContent === "Review 2 bookings")!;

test("several rooms at once follow the same rule: staff go on, with the total in dollars", async () => {
  await draw({ userType: "Staff", credits: "0" }, plan, (host) => {
    assert.equal(reviewAll(host).disabled, false, "Review must not be held back for staff");
    assert.match(host.textContent!, /\$241\.50/);
    assert.doesNotMatch(host.textContent!, /credits/);
  });
  await draw({ userType: "Student", credits: "200" }, plan, (host) => {
    assert.equal(reviewAll(host).disabled, true);
    assert.match(host.textContent!, /241\.50 credits/);
    assert.match(host.textContent!, /You have 200\.00 credits, which is not enough for all 2 rooms/);
  });
});

const card = () => h(BookingCard, { booking: {
  booking_id: "SB1", space_id: "SP1", booking_for_id: "", reference: "MBK-1", facility: "SMUC Active Learning Classroom 3-2",
  date: "2026-12-01", start: "16:30", end: "18:00", status: "Confirmed", purpose: "Team sync", use_type: "Meeting", fee: "120.750000000000000",
  co_bookers: ["Someone Else"], co_booker: false, booked_by: "You",
} });

test("My bookings words a fee for the account signed in, without checking the session again", async () => {
  const staff = await draw({ userType: "Staff", credits: "" }, card, (host) => {
    assert.match(host.textContent!, /\$120\.75/);
    assert.doesNotMatch(host.textContent!, /e-credits/);
  });
  const student = await draw({ userType: "Student", credits: "200" }, card, (host) => {
    assert.match(host.textContent!, /120\.75 e-credits/);
  });
  assert.deepEqual([staff.sessionChecks, student.sessionChecks], [0, 0]);
});
