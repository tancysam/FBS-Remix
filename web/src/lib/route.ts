import { useCallback, useSyncExternalStore } from "react";
import { pageUrl } from "./host";
import { sgtNow } from "./time";

/**
 * The address bar is the source of truth for where you are and what you are
 * searching for, so Back works, a reload keeps your place, and a link can be shared.
 * Shape: `#/find?date=2026-11-20&type=T1`.
 */
export type Page = "find" | "map" | "bookings" | "requests";
const PAGES: Page[] = ["find", "map", "bookings", "requests"];

export interface Route {
  page: Page;
  params: Record<string, string>;
}

function parse(hash: string): Route {
  const [path = "", query = ""] = hash.replace(/^#\/?/, "").split("?");
  const page = (PAGES as string[]).includes(path) ? (path as Page) : "find";
  return { page, params: Object.fromEntries(new URLSearchParams(query)) };
}

function format(route: Route): string {
  const q = new URLSearchParams(Object.entries(route.params).filter(([, v]) => v !== "")).toString();
  return `#/${route.page}${q ? `?${q}` : ""}`;
}

let cached: { hash: string; route: Route } | undefined;
function current(): Route {
  const hash = window.location.hash;
  if (cached?.hash !== hash) cached = { hash, route: parse(hash) };
  return cached.route;
}

const subscribe = (fn: () => void) => {
  window.addEventListener("hashchange", fn);
  return () => window.removeEventListener("hashchange", fn);
};

export function navigate(route: Route, replace = false): void {
  const hash = format(route);
  if (hash === window.location.hash) return;
  if (replace) {
    window.history.replaceState(null, "", hash);
    window.dispatchEvent(new HashChangeEvent("hashchange"));
  } else {
    window.location.hash = hash;
  }
}

export function useRoute(): Route {
  return useSyncExternalStore(subscribe, current);
}

/** Read and patch the query part of the current page. Empty values are removed. */
export function useParams(): [Record<string, string>, (patch: Record<string, string | undefined>, replace?: boolean) => void] {
  const route = useRoute();
  const set = useCallback((patch: Record<string, string | undefined>, replace = true) => {
    const now = current();
    const params = { ...now.params };
    for (const [k, v] of Object.entries(patch)) {
      if (v === undefined || v === "") delete params[k];
      else params[k] = v;
    }
    navigate({ page: now.page, params }, replace);
  }, []);
  return [route.params, set];
}

export const hrefFor = (page: Page, params: Record<string, string> = {}) => format({ page, params });

/** The `href` of a link to a page: the FBSM page's address, so opening it in a new tab or copying it lands on the same place. */
export const linkFor = (page: Page, params: Record<string, string> = {}) => pageUrl(hrefFor(page, params));

/**
 * Links to pages point at the FBSM page (see `linkFor`). A plain click on one stays in the frame and
 * only changes the route; a new tab, a new window or a copied address uses the full address.
 */
export function keepLinksInFrame(): void {
  const prefix = pageUrl("#/");
  document.addEventListener("click", (e) => {
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    const link = e.target instanceof Element ? e.target.closest("a[href]") : null;
    if (!(link instanceof HTMLAnchorElement) || (link.target && link.target !== "_self") || !link.href.startsWith(prefix)) return;
    e.preventDefault();
    goToHash(link.hash);
  });
}

/** Goes to an address built with `hrefFor`. */
export function goToHash(hash: string): void {
  window.location.hash = hash;
}

/**
 * Where you were on each page during this visit, so going to another page and back returns you
 * there instead of to a fresh page. Kept in sessionStorage: it lasts until the tab is closed.
 */
export interface Places {
  last?: Page;
  pages: Partial<Record<Page, { day: string; params: Record<string, string> }>>;
}

/** Things in an address that are acted on once when they arrive, such as a time handed over from the map. */
const ONCE = ["pick"];
const PLACES_KEY = "fbs.places";

const without = (params: Record<string, string>, keys: string[]) =>
  Object.fromEntries(Object.entries(params).filter(([k]) => !keys.includes(k)));

/** Records the page you are on. `today` is the Singapore date. */
export function rememberPlace(places: Places, route: Route, today: string): Places {
  return { last: route.page, pages: { ...places.pages, [route.page]: { day: today, params: without(route.params, ONCE) } } };
}

/** Where you were on `page`. A date chosen on an earlier day is dropped, so a new day starts on today. */
export function placeOn(places: Places, page: Page, today: string): Record<string, string> {
  const kept = places.pages[page];
  if (!kept) return {};
  return kept.day === today ? kept.params : without(kept.params, ["date"]);
}

const today = () => sgtNow().today;

let places: Places = { pages: {} };
/** Records where you are, and keeps it for this tab (not while practising: that page is made up). */
function remember(): void {
  places = rememberPlace(places, current(), today());
  try {
    sessionStorage.setItem(PLACES_KEY, JSON.stringify(places));
  } catch {
    // still remembered for as long as the frame is open
  }
}

if (typeof window !== "undefined") {
  try {
    const raw = sessionStorage.getItem(PLACES_KEY);
    if (raw) {
      const kept = JSON.parse(raw) as Partial<Places>;
      places = { last: kept.last, pages: kept.pages ?? {} };
    }
  } catch {
    // storage is blocked or the entry is damaged: start with nothing remembered
  }
  // Registered before React subscribes, so the links are worked out from the new place.
  if (window.location.hash.startsWith("#/")) remember();
  window.addEventListener("hashchange", remember);
}

/** The address of `page` as you left it. The page you are on is wherever you are now. */
export function placeOf(page: Page): Record<string, string> {
  const now = current();
  if (now.page === page && window.location.hash) return without(now.params, ONCE);
  return placeOn(places, page, today());
}

/** A route to `page` as you left it. */
export const pageHref = (page: Page) => format({ page, params: placeOf(page) });

/** The `href` of a link to `page` as you left it. */
export const pageLink = (page: Page) => pageUrl(pageHref(page));

/** Goes to `page` as you left it, changed by `patch`; an empty or undefined value removes that key. */
export function goTo(page: Page, patch: Record<string, string | undefined> = {}): void {
  const params = { ...placeOf(page) };
  for (const [k, v] of Object.entries(patch)) {
    if (v === undefined || v === "") delete params[k];
    else params[k] = v;
  }
  navigate({ page, params });
}

/** The page you were last on in this tab, for coming back after a reload, or "" for none. */
export function lastPlace(): string {
  return places.last ? pageHref(places.last) : "";
}
