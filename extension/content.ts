import logoSvg from "./assets/icon/icon.svg?raw";
import tabIcon from "./public/icons/icon-32.png?inline";
import { BASE_PATH, BOARD_ON, FRAME_ID, LINK_ATTR, LINK_KEY, ROUTE } from "../web/src/lib/host";

/**
 * Chrome runs this file in the FBSM page and, because the manifest matches blank frames,
 * again in the frame it adds. The page copy lays the frame over FBSM; the frame copy loads the board.
 *
 * This file is kept small on purpose, because both frames read it. The board itself is `board/main.js`
 * (built from web/src/main.tsx by vite.board.config.ts), which only the frame loads, with `import()`.
 * A module imported by a content script runs in the same isolated world as the content script, so FBSM's
 * own scripts cannot reach the board's code, and its requests go out from the page's origin as before.
 * The manifest lists `board/*` in `web_accessible_resources` so that the import is allowed.
 */
declare const chrome: { runtime: { getURL(path: string): string;
  onMessage: { addListener(fn: (message: unknown, sender: unknown, respond: (value: boolean) => void) => void): void };
}; storage: { local: { get(key: string): Promise<Record<string, unknown>> } } };
const HOST_ID = "fbs-remix-host";
/** On <html> while the popup's setting is read: FBSM stays hidden, and the board is not added yet. */
const WAITING = "fbs-remix-waiting";
/** The popup's "Open automatically" setting, kept in `chrome.storage.local`. Missing means on. */
const AUTO_OPEN = "autoOpen";

const HOST_CSS = `
html.${BOARD_ON} { overflow: hidden !important; overscroll-behavior: none !important; }
html.${BOARD_ON} body, html.${WAITING} body { visibility: hidden !important; }
#${HOST_ID} iframe {
  position: fixed; inset: 0; width: 100%; height: 100%; border: 0; margin: 0; padding: 0;
  z-index: 2147483647; background: Canvas; color-scheme: light dark; visibility: visible;
}
html:not(.${BOARD_ON}) #${HOST_ID} iframe { display: none; }
#${HOST_ID} button {
  all: initial; position: fixed; right: 16px; bottom: 16px; z-index: 2147483647;
  display: inline-flex; align-items: center; gap: 8px; padding: 10px 16px; border-radius: 999px; background: #26348c; color: #fff; cursor: pointer;
  font: 600 14px/1.2 system-ui, -apple-system, "Segoe UI", Roboto, sans-serif;
  box-shadow: 0 2px 10px rgb(20 26 46 / 0.35);
  touch-action: manipulation; -webkit-user-select: none; user-select: none; -webkit-tap-highlight-color: transparent;
  transition: transform 160ms cubic-bezier(0.23, 1, 0.32, 1);
}
#${HOST_ID} button:active { transform: scale(0.97); }
@media (prefers-reduced-motion: reduce) { #${HOST_ID} button { transition: none; } }
#${HOST_ID} button svg { width: 16px; height: 16px; }
#${HOST_ID} button:focus-visible { outline: 3px solid #e3c07a; outline-offset: 2px; }
html.${BOARD_ON} #${HOST_ID} button, html.${WAITING} #${HOST_ID} button { display: none; }
`;

// A srcdoc frame resolves links against the page it sits in. The <base> keeps the board's
// "#/..." routes inside the frame, so they neither reload FBSM nor trip up history.replaceState.
const FRAME_HTML =
  '<!doctype html><html lang="en"><head><meta charset="utf-8"><base href="about:srcdoc">' +
  '<meta name="color-scheme" content="light dark"><title>FBS Remix</title></head>' +
  '<body><div id="root"></div></body></html>';

// Board links open this page with their route after "#". Kept before FBSM's scripts, which may change the address.
const startHash = location.hash;

/**
 * Shows the board over the FBSM app, adding its frame the first time. The app is only hidden with CSS
 * and keeps running: it is an OutSystems Reactive app, and taking its DOM away breaks its router.
 * Until this runs the board is not loaded at all, so it sends nothing to FBS.
 */
function showBoard(): void {
  const page = document.documentElement;
  const host = document.getElementById(HOST_ID);
  if (host && !document.getElementById(FRAME_ID)) {
    const frame = document.createElement("iframe");
    frame.id = FRAME_ID;
    frame.title = "FBS Remix";
    frame.srcdoc = FRAME_HTML;
    if (startHash) frame.setAttribute(LINK_ATTR, startHash);
    frame.addEventListener("load", () => {
      if (page.classList.contains(BOARD_ON)) frame.contentWindow?.focus();
    });
    host.prepend(frame);
  }
  page.classList.add(BOARD_ON);
}

/** Adds the board's styles and the "Open FBS Remix" button to the page. The board's frame comes with `showBoard`. */
function preparePage(): void {
  if (document.getElementById(HOST_ID)) return;
  const host = document.createElement("div");
  host.id = HOST_ID;
  const style = document.createElement("style");
  style.textContent = HOST_CSS;
  const reopen = document.createElement("button");
  reopen.type = "button";
  reopen.textContent = "Open FBS Remix";
  // Added as a node, not an image, so FBSM's content policy has no say in whether it shows.
  const logo = new DOMParser().parseFromString(logoSvg, "image/svg+xml").documentElement;
  logo.setAttribute("aria-hidden", "true");
  logo.querySelector("title")?.remove();
  reopen.prepend(logo);
  reopen.addEventListener("click", showBoard);
  host.append(style, reopen);
  // Beside <body>, not inside it, so nothing FBSM does to its own page can drop the board.
  document.documentElement.append(host);
}

const TAB_TITLE = "FBS Remix";

/**
 * Shows the FBS Remix icon and name in the tab. FBSM sets its own icon on every screen (OutSystemsUI's
 * AddFavicon takes the first `link[rel*='icon']`, points it at favicon.png and moves it to the
 * end of <head>), so every icon link on the page is kept pointing at ours instead of adding one
 * that FBSM would take over. Its links are only given a new address, never removed.
 * FBSM also names the tab after each screen ("DashBoard"). That name is kept aside: the tab says
 * "FBS Remix" while the board shows, and FBSM's latest name while the original site does.
 */
function useTab(): void {
  const page = document.documentElement;
  let theirs = document.title;
  const claimTitle = () => {
    const now = document.title;
    if (now !== TAB_TITLE) theirs = now;
    const want = page.classList.contains(BOARD_ON) ? TAB_TITLE : theirs;
    if (now !== want) document.title = want;
  };
  const claim = () => {
    claimTitle();
    const links = document.querySelectorAll<HTMLLinkElement>("link[rel*='icon']");
    for (const link of links) {
      if (link.href !== tabIcon) link.href = tabIcon;
      if (link.type !== "image/png") link.type = "image/png";
    }
    if (links.length || !document.head) return;
    const link = document.createElement("link");
    link.rel = "icon";
    link.type = "image/png";
    link.href = tabIcon;
    document.head.append(link);
  };
  // Only <head> is watched, so the busy FBSM body does not run this. Setting the address changes
  // attributes this then finds already right, so it settles after one pass.
  const watchHead = (head: HTMLHeadElement) => {
    claim();
    new MutationObserver(claim).observe(head, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ["href", "rel"] });
    // The board is hidden and shown again by a class on <html>.
    new MutationObserver(claimTitle).observe(page, { attributes: true, attributeFilter: ["class"] });
  };
  if (document.head) return watchHead(document.head);
  // At document_start the page may have no <head> yet.
  const wait = new MutationObserver(() => {
    if (!document.head) return;
    wait.disconnect();
    watchHead(document.head);
  });
  wait.observe(page, { childList: true });
}

/** Shown in the frame when the board's code cannot be loaded, which happens when the extension changed under an open tab. */
function showLoadError(root: HTMLElement): void {
  const box = document.createElement("div");
  box.setAttribute("role", "alert");
  box.style.cssText = "max-width:28rem;margin:15vh auto;padding:0 16px;font:15px/1.5 system-ui,-apple-system,'Segoe UI',Roboto,sans-serif;text-align:center";
  const title = document.createElement("p");
  title.style.fontWeight = "600";
  title.textContent = "FBS Remix could not start";
  const text = document.createElement("p");
  text.textContent = "The extension may have been updated or reloaded while this tab was open. Reload the page to start it again.";
  const reload = document.createElement("button");
  reload.type = "button";
  reload.textContent = "Reload the page";
  reload.style.cssText = "font:inherit;padding:8px 16px;border-radius:8px;border:1px solid currentColor;background:transparent;color:inherit;cursor:pointer";
  reload.addEventListener("click", () => window.parent.location.reload());
  box.append(title, text, reload);
  root.replaceChildren(box);
}

function startBoard(): void {
  // Asked for straight away, at document_start, so the code is on its way while the frame's document finishes.
  let board: Promise<{ mount(root: HTMLElement): void }>;
  try {
    board = import(/* @vite-ignore */ chrome.runtime.getURL("board/main.js"));
  } catch (error) {
    board = Promise.reject(error);
  }
  const start = () => {
    const root = document.getElementById("root");
    if (!root || root.hasChildNodes()) return;
    board.then(
      ({ mount }) => mount(root),
      (error: unknown) => {
        console.error("FBS Remix could not load the board", error);
        showLoadError(root);
      },
    );
  };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start, { once: true });
  else start();
}

if (window.top === window) {
  if (window.location.pathname.startsWith(BASE_PATH)) {
    const page = document.documentElement;
    const url = new URL(location.href);
    const original = url.searchParams.get("fbs-original") === "1";
    // Asked for by name: the popup's "Open FBS Remix", or a board link this tab has not followed yet
    // (the board notes each one it follows, so reloading the tab goes back to the setting).
    let linked = false;
    try {
      linked = ROUTE.test(startHash) && sessionStorage.getItem(LINK_KEY) !== startHash;
    } catch {
      // storage is blocked; the setting decides
    }
    const asked = url.searchParams.get("fbs-remix") === "1" || linked;
    if (original || url.searchParams.has("fbs-remix")) {
      url.searchParams.delete("fbs-original");
      url.searchParams.delete("fbs-remix");
      history.replaceState(history.state, "", url);
    }
    preparePage();
    if (original) {
      // SMU's own site, with the button to bring the board up.
    } else if (asked) {
      showBoard();
    } else {
      // FBSM stays hidden while the setting is read, so neither it nor the board flashes.
      page.classList.add(WAITING);
      chrome.storage.local
        .get(AUTO_OPEN)
        .then(
          (saved) => {
            if (saved[AUTO_OPEN] !== false) showBoard();
          },
          (error: unknown) => {
            console.error("FBS Remix could not read its settings", error);
            showBoard();
          },
        )
        .finally(() => page.classList.remove(WAITING));
    }
    chrome.runtime.onMessage.addListener((message, _sender, respond) => {
      if (message === "show-original") {
        document.documentElement.classList.remove(BOARD_ON);
        respond(true);
      }
    });
    useTab();
  }
} else if (window.frameElement?.id === FRAME_ID && window.parent === window.top) {
  startBoard();
}
