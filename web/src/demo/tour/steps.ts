import type { Page } from "../../lib/route";
import type { MobileView } from "../../lib/store";
import { DESKTOP_STEPS, PHONE_STEPS, type TourStepId } from "./copy";

/**
 * How each tour step behaves. What a step says lives in `copy.ts`; this file only holds which page it is on, where
 * it points, what it waits for and where its card goes, so wording can change without touching it.
 *
 * The tour runs in practice mode (lib/demo.ts), so it can change page and the person can do things for real.
 */

/** Below this width the board is the phone layout, and the tour uses the phone steps. Same query as BoardPage. */
export const PHONE_QUERY = "(max-width: 639px)";

export type Placement = "bottom" | "top" | "left" | "right";

/** What the person doing a step looks like on screen. Each is told by the page, never by FBS. */
export type CompleteOn =
  /** The booking panel opens (the person picked a time). */
  | "panel-open"
  /** The booking panel moves on to its review step, where SMU's terms are. */
  | "review-open"
  /** The booking panel shows its done screen. */
  | "booking-done"
  /** A room's details open on the map. */
  | "room-open"
  /** The bar with "Continue" shows under the phone board. */
  | "bar-shown"
  /** A request was accepted or declined (the practice service says so). */
  | "answered"
  /** The first room on the board was starred. */
  | "starred";

/** The element that appears when the person has done it. `answered` has none: it comes from the practice service. */
export const COMPLETE_SELECTOR: Record<Exclude<CompleteOn, "answered">, string> = {
  "panel-open": '[data-tour="booking"]',
  "review-open": '[data-tour="terms"]',
  "booking-done": '[data-tour="booking"][data-done]',
  "room-open": '[data-tour="room-details"]',
  "bar-shown": '[data-tour="selected"]',
  starred: '[data-tour="star"][aria-pressed="true"]',
};

export interface StepDef {
  /** What to spotlight: a `data-tour` value (or one of the special targets in `targets.ts`). A list means the first that is on screen. Without one the card is centred (docked at the bottom on a phone). */
  target?: string | readonly string[];
  /** The page the step is on. The tour goes there when the step starts. */
  page: Page;
  /** The step shows its "done" line when this happens as a result of the person trying it. It still waits for Next. */
  advanceOn?: CompleteOn;
  /** What to spotlight once the step is done, if its own target goes away then (the review gives way to the done screen). */
  after?: string | readonly string[];
  /** Where the card prefers to sit beside the target (on a phone: "top" docks it under the header instead of above the nav). */
  placement?: Placement;
  /** The finder view a phone needs for this step to have its target. */
  view?: MobileView;
  /** How long to wait for the target to appear before the step is skipped, in ms. */
  wait?: number;
  /** The person may click inside the spotlight. Elsewhere the hole is covered, so a stray click cannot leave the page. */
  interactive?: boolean;
  /** An animated hint over the free run in the first room. */
  hint?: "drag" | "tap";
  /** If the person skipped the earlier step, the tour does it for them so this step has something to show. */
  prepare?: "open-panel" | "open-sheet";
  /** The step is about the booking panel (or sheet): it is put away when the step is left, so it cannot cover the steps after it. */
  panel?: boolean;
  /** Coming back to this step puts back the free time the earlier steps took, so it can be tried again. */
  fresh?: boolean;
  /** The floor the map starts on. */
  floor?: string;
}

/** The board waits for a made-up list and a made-up week, each a short pause behind the one before. */
const SLOW_MS = 8000;
/** Anything else is already on screen or it is not coming. */
export const QUICK_MS = 600;
/** The floor the practice rooms are placed on. SCIS1 level 2 has the first room, "SCIS1 GSR 2-3". */
export const MAP_FLOOR = "scis1-2";
/** The room on the map that the tour points at. */
export const MAP_ROOM = "SCIS1 GSR 2-3";

export const STEPS: Record<TourStepId, StepDef> = {
  welcome: { page: "find" },
  date: { page: "find", target: "date", placement: "bottom" },
  filters: { page: "find", target: "filters", placement: "bottom" },
  drag: { page: "find", target: "drag", advanceOn: "panel-open", interactive: true, hint: "drag", fresh: true, wait: SLOW_MS, placement: "bottom" },
  // Opened for the person if they went straight to Next, so there is always a panel to point at.
  booking: { page: "find", target: "booking", advanceOn: "review-open", interactive: true, prepare: "open-panel", panel: true, fresh: true, placement: "left", wait: SLOW_MS },
  // Only there once the purpose is typed and Review booking pressed. Without that, the step is skipped (the target never comes).
  // Once booked, the terms give way to the done screen, which is still the panel.
  terms: { page: "find", target: "terms-panel", after: "booking", advanceOn: "booking-done", interactive: true, panel: true, placement: "left", wait: QUICK_MS },
  room: { page: "find", target: "room", placement: "right", wait: SLOW_MS },
  // The whole room cell, star and name, so the card beside it never covers the room it is about.
  favourite: { page: "find", target: "room", advanceOn: "starred", interactive: true, placement: "right", wait: SLOW_MS },
  finder: { page: "find", target: "finder", placement: "bottom" },
  map: { page: "map", floor: MAP_FLOOR, target: "map-room", advanceOn: "room-open", interactive: true, wait: SLOW_MS },
  bookings: { page: "bookings", target: "booking-card", wait: SLOW_MS },
  requests: { page: "requests", target: "request", advanceOn: "answered", interactive: true, wait: SLOW_MS },
  notices: { page: "find", target: "notices", placement: "bottom", wait: 2500 },
  account: { page: "find", target: "account", placement: "bottom" },
  finish: { page: "find" },

  "m-welcome": { page: "find" },
  "m-switch": { page: "find", target: "switch", wait: SLOW_MS },
  "m-quick": { page: "find", target: "quick", view: "quick", wait: SLOW_MS },
  "m-board": { page: "find", target: "drag", view: "board", advanceOn: "bar-shown", interactive: true, hint: "tap", fresh: true, wait: SLOW_MS },
  // The bar's Continue button first, then the sheet it opens.
  "m-booking": { page: "find", target: ["booking", "selected"], view: "board", advanceOn: "review-open", interactive: true, prepare: "open-sheet", panel: true, fresh: true, placement: "top", wait: SLOW_MS },
  "m-terms": { page: "find", target: "terms-panel", after: "booking", view: "board", advanceOn: "booking-done", interactive: true, panel: true, placement: "top", wait: QUICK_MS },
  // The first room sits near the top, so the card docks at the bottom, clear of it.
  "m-favourite": { page: "find", target: "room", view: "board", advanceOn: "starred", interactive: true, wait: SLOW_MS },
  "m-map": { page: "map", floor: MAP_FLOOR, target: "map-room", advanceOn: "room-open", interactive: true, wait: SLOW_MS },
  "m-bookings": { page: "bookings", target: "booking-card", wait: SLOW_MS },
  "m-requests": { page: "requests", target: "request", advanceOn: "answered", interactive: true, wait: SLOW_MS },
  "m-notices": { page: "find", target: "notices", wait: 2500 },
  "m-account": { page: "find", target: "account", wait: SLOW_MS },
  "m-finish": { page: "find" },
};

/**
 * What to change in the address when a step starts, on top of where the person last was on that page.
 * `day` is the day the practice works on (see `demoDay`); the steps that use the free run are on that day,
 * and today's date is left out because the board treats no date as today.
 */
export function enterParams(def: StepDef, day: { date: string; today: string }): Record<string, string | undefined> {
  if (def.page === "map") return { floor: def.floor, room: "" };
  if (def.page === "find" && (def.hint || def.prepare)) return { date: day.date === day.today ? undefined : day.date };
  return {};
}

/** The steps for this screen size, in order. */
export const stepsFor = (phone: boolean): readonly TourStepId[] => (phone ? PHONE_STEPS : DESKTOP_STEPS);

/**
 * Where to go from step `from` in direction `dir`, skipping steps whose target is not there.
 * Returns the step reached, `"end"` when going forward runs out of steps, or `"start"` when going back does.
 * (The tour itself waits for each target to appear; this is the same walk with the answer already known.)
 */
export function resolveStep(ids: readonly TourStepId[], from: number, dir: 1 | -1, present: (id: TourStepId) => boolean): number | "end" | "start" {
  for (let i = from + dir; i >= 0 && i < ids.length; i += dir) {
    const def = STEPS[ids[i]!];
    if (!def.target || present(ids[i]!)) return i;
  }
  return dir > 0 ? "end" : "start";
}

export interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}
export interface Size {
  w: number;
  h: number;
}
export type Side = Placement | "inside" | "center";

const clamp = (value: number, low: number, high: number) => Math.max(low, Math.min(value, Math.max(low, high)));

/**
 * Where the card goes, as its top left corner. It sits beside the target on the first side with room, in the
 * order of the hint and then bottom, top, right, left, and slides along that side to stay inside the screen.
 * When the target is too big to leave room (the board), the card sits inside it, in its bottom right corner.
 * With no target it is centred.
 */
export function placeCard(target: Box | null, card: Size, view: Size, hint?: Placement, gap = 14, margin = 16): { x: number; y: number; side: Side } {
  const inView = (x: number, y: number) => ({ x: clamp(x, margin, view.w - card.w - margin), y: clamp(y, margin, view.h - card.h - margin) });
  if (!target) return { ...inView((view.w - card.w) / 2, (view.h - card.h) / 2), side: "center" };

  const middleX = target.x + target.w / 2 - card.w / 2;
  const middleY = target.y + target.h / 2 - card.h / 2;
  const fits: Record<Placement, () => { x: number; y: number } | undefined> = {
    bottom: () => (target.y + target.h + gap + card.h <= view.h - margin ? inView(middleX, target.y + target.h + gap) : undefined),
    top: () => (target.y - gap - card.h >= margin ? inView(middleX, target.y - gap - card.h) : undefined),
    right: () => (target.x + target.w + gap + card.w <= view.w - margin ? inView(target.x + target.w + gap, middleY) : undefined),
    left: () => (target.x - gap - card.w >= margin ? inView(target.x - gap - card.w, middleY) : undefined),
  };
  const order: Placement[] = [...(hint ? [hint] : []), ...(["bottom", "top", "right", "left"] as const).filter((side) => side !== hint)];
  for (const side of order) {
    const spot = fits[side]();
    if (spot) return { ...spot, side };
  }

  // Inside the part of the target that is on screen.
  const left = Math.max(target.x, 0);
  const top = Math.max(target.y, 0);
  const right = Math.min(target.x + target.w, view.w);
  const bottom = Math.min(target.y + target.h, view.h);
  return { ...inView(right - card.w - gap, bottom - card.h - gap), side: "inside", ...(left > right || top > bottom ? inView(middleX, middleY) : {}) };
}
