/**
 * The demo page's stand-in for `src/lib/host.ts`, swapped in at build time. The demo is a page of its own inside the extension, with no
 * FBSM page underneath, so "show the original site" opens SMU's FBS in a new tab instead.
 */
export const BOARD_ON = "fbs-board-on";
export const FRAME_ID = "fbs-remix-board";
export const BASE_PATH = "/FBSMobile_UI/";
export const LINK_ATTR = "data-link";
export const FBS_URL = "https://fbsm.intranet.smu.edu.sg/FBSMobile_UI/";
export const pageUrl = (hash: string): string => new URL(hash, location.href).href;
export function refreshPage(): void {
  window.location.reload();
}
export function showOriginalSite(): void {
  window.open(FBS_URL, "_blank", "noopener");
}
export function onBoardShown(_fn: () => void): () => void {
  return () => {};
}
/** The demo page is already the demo, so its welcome note has nothing to link to. */
export const demoUrl = (): string | null => null;
export const IS_DEMO = true;
