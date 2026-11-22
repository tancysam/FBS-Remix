import { demoRun } from "../sample-service";
import { type Box, MAP_ROOM } from "./steps";

/**
 * Finding the things the tour points at. Most are an element with a `data-tour` attribute. A few have no
 * attribute of their own: the free run to drag across is a row of separate cells, a room on the map is a
 * button the plan draws, and the first booking or request is the first card on its page.
 */

export interface Found {
  box: Box;
  /** The element (or the first of them) the box was measured from. */
  el: HTMLElement;
}

const SELECTORS: Record<string, string> = {
  "booking-card": "#main article",
  request: "#main article",
  /** The booking panel once it has reached its review step: the whole panel, so Confirm booking is inside the spotlight. */
  "terms-panel": '[data-tour="booking"]:has([data-tour="terms"])',
  "map-room": `section[aria-label="Floor plan"] button[aria-label="${MAP_ROOM}"]`,
};

const isVisible = (el: Element) => {
  const r = el.getBoundingClientRect();
  return r.width > 0 && r.height > 0;
};

const boxOf = (r: DOMRect): Box => ({ x: r.x, y: r.y, w: r.width, h: r.height });

/** The board's grid, and the width of its sticky room column, which the cells scroll under. */
function board(): { el: HTMLElement; nameWidth: number } | undefined {
  const el = document.querySelector<HTMLElement>("[data-board]");
  return el ? { el, nameWidth: parseFloat(el.style.getPropertyValue("--nw")) || 0 } : undefined;
}

/** The cells of the practice run in the first room, left to right. All of them or none. */
export function runCells(): HTMLElement[] {
  const run = demoRun();
  const row = document.querySelector(`[role="row"][data-room="${CSS.escape(run.roomId)}"]`);
  if (!row) return [];
  const cells = [...row.querySelectorAll<HTMLElement>("[data-free][data-col]")]
    .filter((cell) => {
      const col = Number(cell.dataset["col"]);
      return col >= run.from && col < run.to;
    })
    .sort((a, b) => Number(a.dataset["col"]) - Number(b.dataset["col"]));
  return cells.length === run.to - run.from ? cells : [];
}

/** The run as one box, cut to the part of the board that is on screen (the room column covers the start of the track). */
function findRun(): Found | undefined {
  const cells = runCells();
  const grid = board();
  const first = cells[0];
  const last = cells.at(-1);
  if (!first || !last || !grid) return undefined;
  const a = first.getBoundingClientRect();
  const b = last.getBoundingClientRect();
  const view = grid.el.getBoundingClientRect();
  const left = Math.max(a.left, view.left + grid.nameWidth);
  const right = Math.min(b.right, view.right);
  if (right - left < 4 || !isVisible(first)) return undefined;
  return { el: first, box: { x: left, y: a.y, w: right - left, h: a.height } };
}

export function findTarget(name: string): Found | undefined {
  if (name === "drag") return findRun();
  const el = [...document.querySelectorAll<HTMLElement>(SELECTORS[name] ?? `[data-tour="${name}"]`)].find(isVisible);
  return el && { el, box: boxOf(el.getBoundingClientRect()) };
}

/** The first of the names that is on screen. */
export function findFirst(names: string | readonly string[]): (Found & { name: string }) | undefined {
  for (const name of typeof names === "string" ? [names] : names) {
    const found = findTarget(name);
    if (found) return { ...found, name };
  }
  return undefined;
}

/** Brings the target into view. The run is scrolled sideways on the board, since the board is wider than a phone. */
export function reveal(found: Found & { name: string }, behavior: ScrollBehavior): void {
  if (found.name === "terms-panel") {
    // The panel's text scrolls inside it. Show the end of it, where the terms and Confirm booking are.
    const body = found.el.querySelector<HTMLElement>(".overflow-y-auto");
    body?.scrollTo({ top: body.scrollHeight, behavior });
    return;
  }
  if (found.name !== "drag") {
    found.el.scrollIntoView({ block: "nearest", behavior });
    return;
  }
  const grid = board();
  const cells = runCells();
  const first = cells[0];
  const last = cells.at(-1);
  if (!grid || !first || !last) return;
  first.closest("[role=row]")?.scrollIntoView({ block: "nearest", behavior });
  const view = grid.el.getBoundingClientRect();
  const visibleFrom = view.left + grid.nameWidth;
  const a = first.getBoundingClientRect();
  const b = last.getBoundingClientRect();
  if (a.left >= visibleFrom + 8 && b.right <= view.right - 8) return;
  grid.el.scrollTo({ left: grid.el.scrollLeft + (a.left - visibleFrom - 24), behavior });
}

/** What a person would do to open the booking panel: click a free cell in the practice run. */
export function openBookingPanel(): boolean {
  const cell = runCells()[1];
  cell?.click();
  return Boolean(cell);
}

/** On a phone a chosen time shows as a bar; Continue opens the booking sheet. */
export function openBookingSheet(): boolean {
  const buttons = document.querySelectorAll<HTMLElement>('[data-tour="selected"] button');
  const button = buttons[buttons.length - 1];
  button?.click();
  return Boolean(button);
}

/** Puts away the booking panel, or on a phone the bar, the way its own close button does. It only clears the selection. */
export function closeBookingPanel(): void {
  document.querySelector<HTMLElement>('[data-tour="booking"] button[aria-label^="Close booking panel"]')?.click();
  document.querySelector<HTMLElement>('[data-tour="selected"] button[aria-label="Clear the selection"]')?.click();
}
