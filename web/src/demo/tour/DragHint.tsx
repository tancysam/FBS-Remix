import { useEffect, useState } from "react";
import { TOUR_UI } from "./copy";
import { runCells } from "./targets";

/**
 * A ghost pointer that shows what to do over the free run in the first room: it presses on a free cell, drags
 * across three of them while a band grows under it, lets go, fades, and starts again (on a phone it taps).
 * It only draws; every click goes through to the board. It is placed from the real cells, so it follows the board
 * when the page scrolls or resizes, and it stops for good (`onTouch`) once the person touches the board.
 *
 * The motion is in index.css (`tour-ghost`, `tour-band`, `tour-tap`, `tour-ripple`) and uses transform and opacity
 * only. With reduced motion nothing moves: the pointer stands at the start and an arrow runs along the cells.
 */

interface Spot {
  /** Centre of the first cell the pointer touches, in viewport pixels. */
  x: number;
  y: number;
  /** One half hour wide, and the height of the cell. */
  cell: number;
  h: number;
}

/** How many cells the drag covers. */
const REACH = 3;

/** Where the hint's first cell is on screen, kept up to date the way the spotlight is. */
function useSpot(): Spot | null {
  const [spot, setSpot] = useState<Spot | null>(null);
  useEffect(() => {
    let frame = 0;
    const measure = () => {
      frame = 0;
      const cells = runCells();
      const a = cells[1];
      if (!a) return setSpot(null);
      const r = a.getBoundingClientRect();
      const next = { x: Math.round(r.x + r.width / 2), y: Math.round(r.y + r.height / 2), cell: Math.round(r.width), h: Math.round(r.height) };
      setSpot((prev) => (prev && prev.x === next.x && prev.y === next.y && prev.cell === next.cell && prev.h === next.h ? prev : next));
    };
    const schedule = () => {
      if (!frame) frame = requestAnimationFrame(measure);
    };
    const settleUntil = performance.now() + 700;
    let settling = 0;
    const settle = () => {
      measure();
      if (performance.now() < settleUntil) settling = requestAnimationFrame(settle);
    };
    settle();
    window.addEventListener("resize", schedule);
    window.addEventListener("scroll", schedule, true);
    const poll = setInterval(schedule, 250);
    return () => {
      cancelAnimationFrame(frame);
      cancelAnimationFrame(settling);
      clearInterval(poll);
      window.removeEventListener("resize", schedule);
      window.removeEventListener("scroll", schedule, true);
    };
  }, []);
  return spot;
}

/** Calls `onTouch` the first time the person presses or types on the board. */
function useTouched(onTouch: () => void): void {
  useEffect(() => {
    const inBoard = (e: Event) => e.target instanceof Element && Boolean(e.target.closest("[data-board]"));
    const handler = (e: Event) => inBoard(e) && onTouch();
    document.addEventListener("pointerdown", handler, true);
    document.addEventListener("keydown", handler, true);
    return () => {
      document.removeEventListener("pointerdown", handler, true);
      document.removeEventListener("keydown", handler, true);
    };
  }, [onTouch]);
}

function Pointer() {
  return (
    <svg width="22" height="28" viewBox="0 0 22 28" className="fill-ink stroke-surface drop-shadow-md" strokeWidth="1.5" strokeLinejoin="round" aria-hidden>
      <path d="M2 2 L2 22 L7.4 17.4 L11 25.6 L14.6 24 L11 15.8 L18.4 15.4 Z" />
    </svg>
  );
}

export function DragHint({ phone, onTouch }: { phone: boolean; onTouch: () => void }) {
  const spot = useSpot();
  useTouched(onTouch);
  if (!spot) return null;
  const dx = spot.cell * (REACH - 1);
  const left = spot.x - spot.cell / 2;
  return (
    <div aria-hidden className="tour-hint-in pointer-events-none absolute inset-0">
      {phone ? (
        <>
          <div className="tour-flash absolute rounded-md border-2 border-brand bg-brand/20" style={{ left, top: spot.y - spot.h / 2 + 2, width: spot.cell, height: spot.h - 4 }} />
          <div className="tour-ripple absolute size-12 rounded-full border-2 border-brand" style={{ left: spot.x - 24, top: spot.y - 24 }} />
          <div className="tour-tap absolute" style={{ left: spot.x, top: spot.y }}>
            <div className="-translate-x-1/2 -translate-y-1/2 size-8 rounded-full border-2 border-surface bg-ink/75 shadow-pop" />
            <span className="absolute top-5 left-3 rounded-full bg-ink px-2.5 py-1 text-xs font-medium whitespace-nowrap text-bg shadow-pop">{TOUR_UI.tapHint}</span>
          </div>
        </>
      ) : (
        <>
          <div
            className="tour-band absolute origin-left rounded-md border-2 border-brand bg-brand/20"
            style={{ left, top: spot.y - spot.h / 2 + 2, width: spot.cell * REACH, height: spot.h - 4 }}
          />
          <svg className="tour-arrow absolute" width={dx} height="14" style={{ left: spot.x, top: spot.y + spot.h / 2 + 2 }} aria-hidden>
            <line x1="0" y1="7" x2={Math.max(dx - 6, 0)} y2="7" className="stroke-brand" strokeWidth="2" strokeLinecap="round" />
            <path d={`M${dx - 9} 1.5 L${dx - 1} 7 L${dx - 9} 12.5`} className="fill-none stroke-brand" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
          <div className="tour-ghost absolute" style={{ left: spot.x, top: spot.y, ["--dx" as string]: `${dx}px` }}>
            <Pointer />
            <span className="absolute -top-9 left-3 rounded-full bg-ink px-2.5 py-1 text-xs font-medium whitespace-nowrap text-bg shadow-pop">{TOUR_UI.dragHint}</span>
          </div>
        </>
      )}
    </div>
  );
}
