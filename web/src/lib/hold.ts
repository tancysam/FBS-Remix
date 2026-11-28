import { useCallback, useEffect, useRef } from "react";

/** How long a finger rests on a free slot before moving it chooses time instead of scrolling. */
export const HOLD_MS = 350;
/** How far a finger may drift while it waits and still count as resting, in pixels. */
const SLOP = 8;
/** How close to either end of the hours a held finger has to be for the board to scroll on its own, in pixels. */
const EDGE = 40;
/** The fastest that scrolling goes, in pixels a frame: about ten half hours a second on a phone. */
const EDGE_SPEED = 6;

export interface Hold {
  /** The finger has rested long enough. From here the board does not scroll, and moves go to `move`. */
  start: () => void;
  move: (clientX: number) => void;
  /** The finger has lifted, or the gesture was lost, after `start`. */
  end: () => void;
}

/**
 * Choosing time by touch without taking scrolling away. A touch that moves first is a scroll, and the browser keeps
 * it. A touch that rests on a free slot for `HOLD_MS` becomes a drag: the slot fills while it waits (`data-holding`,
 * styled in index.css), then the board stops scrolling and the finger sets the time until it lifts. Near either end
 * of the hours the board scrolls on its own, so a drag can reach hours that are off screen.
 *
 * Browsers decide when a touch begins whether it may stop scrolling, so the scroller keeps one touchmove listener
 * that is not passive. It does nothing unless a hold has started. The other listeners go on the touched element
 * itself, because touch events keep going to it even if it leaves the page mid-gesture.
 *
 * A pen that sends no touch events is followed by its pointer events instead (see `penOnly`).
 *
 * Returns `begin`, to call from the pointerdown of a touch or pen on a free slot.
 */
export function useTouchHold(scroller: HTMLElement | null) {
  const stop = useRef<(() => void) | null>(null);
  const holding = useRef(false);

  useEffect(() => {
    if (!scroller) return;
    const block = (ev: TouchEvent) => {
      if (holding.current && ev.cancelable) ev.preventDefault();
    };
    // Android opens a menu on a long press; while a hold is waiting or running, the press is the board's.
    const menu = (ev: Event) => {
      if (stop.current) ev.preventDefault();
    };
    scroller.addEventListener("touchmove", block, { passive: false });
    scroller.addEventListener("contextmenu", menu);
    return () => {
      scroller.removeEventListener("touchmove", block);
      scroller.removeEventListener("contextmenu", menu);
      stop.current?.();
    };
  }, [scroller]);

  return useCallback(
    (e: PointerEvent, cell: HTMLElement, hold: Hold) => {
      if (!scroller) return;
      stop.current?.();
      const target = e.target as HTMLElement;
      const x0 = e.clientX;
      const y0 = e.clientY;
      let x = x0;
      let held = false;
      let frame = 0;

      cell.dataset["holding"] = "";
      const timer = window.setTimeout(() => {
        held = true;
        holding.current = true;
        delete cell.dataset["holding"];
        navigator.vibrate?.(10);
        hold.start();
      }, HOLD_MS);

      const edgeScroll = () => {
        frame = 0;
        const rect = scroller.getBoundingClientRect();
        const nw = parseFloat(scroller.style.getPropertyValue("--nw")) || 0;
        const start = rect.left + nw + EDGE;
        const end = rect.right - EDGE;
        const depth = x < start ? x - start : x > end ? x - end : 0;
        if (!depth) return;
        const before = scroller.scrollLeft;
        scroller.scrollLeft = before + Math.max(-1, Math.min(1, depth / EDGE)) * EDGE_SPEED;
        if (scroller.scrollLeft === before) return;
        hold.move(x);
        frame = requestAnimationFrame(edgeScroll);
      };

      const onMove = (ev: TouchEvent) => {
        const t = ev.touches[0];
        // A second finger is a pinch, not a choice.
        if (!t || ev.touches.length > 1) return finish();
        if (!held) {
          if (Math.abs(t.clientX - x0) > SLOP || Math.abs(t.clientY - y0) > SLOP) finish();
          return;
        }
        if (ev.cancelable) ev.preventDefault();
        x = t.clientX;
        hold.move(x);
        if (!frame) frame = requestAnimationFrame(edgeScroll);
      };
      const onEnd = (ev: TouchEvent) => {
        if (ev.touches.length > 0) return;
        // No click after a hold: the hold has already chosen.
        if (held && ev.cancelable) ev.preventDefault();
        finish();
      };
      // Before the hold, the browser starting to scroll ends the wait.
      const onLost = () => {
        if (!held) finish();
      };

      // A pen can send no touch events at all, as on Windows. Then its pointer events take their place: lifting it
      // ends the wait or the drag, and losing it to the browser ends either. A pen that does send touch events, like
      // an Apple Pencil, goes through the touch listeners above and nothing here.
      let touches = false;
      const onTouchStart = () => {
        touches = true;
      };
      const penOnly = (ev: PointerEvent) => e.pointerType === "pen" && !touches && ev.pointerId === e.pointerId;
      const onPenMove = (ev: PointerEvent) => {
        if (!penOnly(ev)) return;
        if (!held) {
          if (Math.abs(ev.clientX - x0) > SLOP || Math.abs(ev.clientY - y0) > SLOP) finish();
          return;
        }
        x = ev.clientX;
        hold.move(x);
        if (!frame) frame = requestAnimationFrame(edgeScroll);
      };
      const onPenUp = (ev: PointerEvent) => {
        if (penOnly(ev)) finish();
      };

      function finish() {
        window.clearTimeout(timer);
        cancelAnimationFrame(frame);
        delete cell.dataset["holding"];
        target.removeEventListener("touchmove", onMove);
        target.removeEventListener("touchend", onEnd);
        target.removeEventListener("touchcancel", finish);
        target.removeEventListener("pointercancel", onLost);
        target.removeEventListener("touchstart", onTouchStart);
        window.removeEventListener("pointermove", onPenMove);
        window.removeEventListener("pointerup", onPenUp);
        window.removeEventListener("pointercancel", onPenUp);
        scroller!.removeEventListener("scroll", onLost);
        holding.current = false;
        stop.current = null;
        if (held) {
          held = false;
          hold.end();
        }
      }

      target.addEventListener("touchmove", onMove, { passive: false });
      target.addEventListener("touchend", onEnd);
      target.addEventListener("touchcancel", finish);
      target.addEventListener("pointercancel", onLost);
      target.addEventListener("touchstart", onTouchStart);
      window.addEventListener("pointermove", onPenMove);
      window.addEventListener("pointerup", onPenUp);
      window.addEventListener("pointercancel", onPenUp);
      scroller.addEventListener("scroll", onLost, { passive: true });
      stop.current = finish;
    },
    [scroller],
  );
}
