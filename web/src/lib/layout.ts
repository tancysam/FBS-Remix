import { useMediaQuery } from "./hooks";

/**
 * Where the booking panel goes, chosen once from the window's width so the board and both panels agree.
 * - `docked`: beside the board, which gets narrower. Only where the board keeps enough width for its room names.
 * - `drawer`: over the right of the board, which keeps its width. Half-screen windows and tablets.
 * - `sheet`: up from the bottom, after the "Selected time" bar's Continue. Phones.
 */
export type PanelMode = "docked" | "drawer" | "sheet";

/** Phones: the bottom sheet, the compact board and the phone tour all start below this. */
export const PHONE_QUERY = "(max-width: 639px)";
/** From here the panel sits beside the board: 380 px of panel still leaves about 800 px of board. */
const DOCK_QUERY = "(min-width: 1200px)";
/** Width of the docked panel and the drawer, in pixels. */
export const PANEL_WIDTH = 380;

export function usePanelMode(): PanelMode {
  const phone = useMediaQuery(PHONE_QUERY);
  const docked = useMediaQuery(DOCK_QUERY);
  return phone ? "sheet" : docked ? "docked" : "drawer";
}
