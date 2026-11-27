/**
 * The board runs in a frame laid over the FBSM page. The page itself is `window.parent`;
 * it shows the board while its root element carries `BOARD_ON`.
 */
export const BOARD_ON = "fbs-board-on";
export const FRAME_ID = "fbs-remix-board";
/** Where FBSM lives on its site. The extension runs only under it. */
export const BASE_PATH = "/FBSMobile_UI/";
/** An attribute of the board frame: the page's address fragment as it was when the page started loading. */
export const LINK_ATTR = "data-link";
/** An address fragment that is a board link, such as `#/find?date=...`. */
export const ROUTE = /^#\/(find|map|bookings|requests)\b/;
/** In sessionStorage: the last board link this tab followed, so each link is followed only once. */
export const LINK_KEY = "fbs.link";

/**
 * The FBSM page's address for a board route such as `#/find?date=...`. The frame's own address is
 * `about:srcdoc`, which means nothing in another tab, so links use this one instead.
 */
export function pageUrl(hash: string): string {
  return new URL(BASE_PATH + hash, window.parent.location.origin).href;
}

const page = () => window.parent.document.documentElement;

/** Reloads the FBSM page and board together to pick up the current sign-in session. */
export function refreshPage(): void {
  window.parent.location.reload();
}

/** Hides the board so the FBSM page underneath can be used, for example to sign in. */
export function showOriginalSite(): void {
  page().classList.remove(BOARD_ON);
}

/** Calls `fn` each time the board comes back into view. */
export function onBoardShown(fn: () => void): () => void {
  let on = page().classList.contains(BOARD_ON);
  const observer = new MutationObserver(() => {
    const now = page().classList.contains(BOARD_ON);
    if (now && !on) fn();
    on = now;
  });
  observer.observe(page(), { attributes: true, attributeFilter: ["class"] });
  return () => observer.disconnect();
}

declare const chrome: { runtime?: { getURL(path: string): string } };

/**
 * Where the extension's demo page opens (`demo.html`, listed in the manifest's `web_accessible_resources` so a link
 * from the FBSM page may reach it). Null if the extension's address cannot be worked out.
 */
export function demoUrl(): string | null {
  try {
    return chrome.runtime?.getURL("demo.html") ?? null;
  } catch {
    return null;
  }
}

/** True on the extension's demo page, which swaps in its own `host.ts`. */
export const IS_DEMO = false;
