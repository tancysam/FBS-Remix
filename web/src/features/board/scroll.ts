import { byKeyboard } from "../../lib/input";

/** The hours the board's scroll position shows, in half-hour slots. */
export function gridView(node: HTMLElement, rangeFirst: number): { cw: number; first: number; size: number } {
  const cw = parseFloat(node.style.getPropertyValue("--cw")) || 1;
  const nw = parseFloat(node.style.getPropertyValue("--nw")) || 0;
  return { cw, first: rangeFirst + node.scrollLeft / cw, size: (node.clientWidth - nw) / cw };
}

/** Scrolls the board so this slot is at its left edge. */
export function scrollGridTo(node: HTMLElement, rangeFirst: number, slot: number, smooth = true) {
  const calm = byKeyboard() || window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  node.scrollTo({ left: Math.max(0, (slot - rangeFirst) * gridView(node, rangeFirst).cw), behavior: smooth && !calm ? "smooth" : "auto" });
}

/**
 * Dragging a board's time row with a mouse pans the board, like grabbing a map. Touch already scrolls it natively.
 * The row gets `data-panning` while it moves, for the grabbing cursor.
 */
export function panWithPointer(e: React.PointerEvent<HTMLElement>, node: HTMLElement | null) {
  if (!node || e.pointerType === "touch" || e.button !== 0) return;
  const bar = e.currentTarget;
  const x0 = e.clientX;
  const from = node.scrollLeft;
  let moved = false;
  const move = (ev: PointerEvent) => {
    if (ev.buttons === 0) return up();
    const dx = ev.clientX - x0;
    if (!moved && Math.abs(dx) < 4) return;
    if (!moved) bar.dataset["panning"] = "";
    moved = true;
    const left = from - dx;
    if (node.scrollLeft !== left) node.scrollLeft = left;
  };
  const up = () => {
    delete bar.dataset["panning"];
    window.removeEventListener("pointermove", move);
    window.removeEventListener("pointerup", up);
    window.removeEventListener("pointercancel", up);
  };
  window.addEventListener("pointermove", move);
  window.addEventListener("pointerup", up);
  window.addEventListener("pointercancel", up);
}
