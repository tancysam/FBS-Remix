import clsx from "clsx";
import { Expand, MapPin, Minus, Plus } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { FloorMap } from "./FloorMap";
import { type Floor, KINDS, type Space, spaceName } from "./floors";
import type { Point } from "./geometry";
import { layOut, type Size } from "./labels";
import { IconButton } from "../../ui/kit";
import { createFloorView, type FloorView } from "./scene";

/** The largest and smallest a room's number is drawn, and the smallest any other writing is, in CSS pixels. */
const TYPE = { most: 13, least: 8, faint: 7 };
/**
 * On a plan narrower than the map page's usual 40rem (a phone), the whole floor is shown first, so the writing may
 * get smaller than usual before a room's label needs a backing of its own; zooming in brings it back to size.
 */
const NARROW_TYPE = { most: 13, least: 5, faint: 7 };
const NARROW = 640;
/** How much a press of a zoom button, or a double tap, zooms. */
const ZOOM_STEP = 1.6;
const DOUBLE_TAP = { ms: 300, px: 30 };

/**
 * One floor as a model seen from straight above. The eye drifts a little towards a mouse pointer and
 * goes back when it leaves; it stays still for touch and for people who ask for less motion. Each
 * bookable room has a real button on it, so the plan works with the keyboard; a click anywhere else in
 * the room does the same. Where the browser has no WebGL, the flat plan is shown.
 */
export function FloorScene({ floor, selected, onSelect, className }: { floor: Floor; selected?: string; onSelect: (space: Space) => void; className?: string }) {
  const wrap = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const view = useRef<FloorView | null>(null);
  const labels = useRef(new Map<string, HTMLElement>());
  /** The labels wait for the first drawing, which is what says where they go. */
  const [placed, setPlaced] = useState(false);
  const [flat, setFlat] = useState(false);
  /** Where on the plan each label's middle goes. */
  const spots = useRef(new Map<string, Point>());
  const hovered = useRef<string | undefined>(undefined);

  // While the eye is moving the labels follow it in fractions of a pixel, or they would hop a whole pixel at a time
  // beside a model that glides. Once it is still they sit on whole pixels, where text is sharpest, and are sized to fit.
  const moveLabels = useCallback(
    (moving: boolean) => {
      const scale = view.current?.scale() ?? 0;
      if (scale > 0 && !moving) {
        // Every label is measured in em first, then all are written, so the page is laid out once.
        const em = (part: Element | null, font: number): Size => (part instanceof HTMLElement ? [part.offsetWidth / font, part.offsetHeight / font] : [0, 0]);
        const plan = layOut(
          floor,
          (space) => {
            const el = labels.current.get(space.id);
            if (!el) return undefined;
            const font = parseFloat(el.style.fontSize) || TYPE.most;
            if (space.kind === "other") return { text: em(el, font) };
            return { letters: em(el.querySelector("[data-letters]"), font), number: em(el.querySelector("[data-number]"), font) };
          },
          scale,
          (wrap.current?.clientWidth ?? NARROW) < NARROW ? NARROW_TYPE : TYPE,
        );
        for (const [id, p] of plan) {
          const el = labels.current.get(id)!;
          el.style.fontSize = `${p.size.toFixed(1)}px`;
          el.style.visibility = p.hidden ? "hidden" : "";
          el.dataset["layout"] = p.layout;
          if (p.tag) el.dataset["tag"] = "";
          else delete el.dataset["tag"];
          spots.current.set(id, p.at);
        }
      }
      const px = (v: number) => (moving ? v.toFixed(2) : Math.round(v));
      for (const [id, el] of labels.current) {
        const spot = spots.current.get(id) ?? floor.spaces.find((s) => s.id === id)?.at;
        const p = spot && view.current?.place(spot);
        if (p) el.style.transform = `translate3d(${px(p.x)}px, ${px(p.y)}px, 0) translate(-50%, -50%)${el.dataset["layout"] === "turn" ? " rotate(-90deg)" : ""}`;
      }
      setPlaced(true);
    },
    [floor],
  );

  useEffect(() => {
    if (!canvas.current || !wrap.current) return;
    spots.current.clear();
    let made: FloorView;
    try {
      made = createFloorView(canvas.current, floor, moveLabels);
    } catch {
      return setFlat(true);
    }
    view.current = made;
    const size = new ResizeObserver(() => made.resize());
    size.observe(wrap.current);
    const theme = new MutationObserver(() => made.recolour());
    theme.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });
    return () => {
      size.disconnect();
      theme.disconnect();
      made.dispose();
      view.current = null;
    };
  }, [floor, moveLabels]);

  useEffect(() => {
    view.current?.setSelected(selected);
    const space = selected ? floor.spaces.find((s) => s.id === selected) : undefined;
    if (space) view.current?.show(space.at);
  }, [floor, selected]);

  // Zooming: pinch, double tap, the buttons, or a trackpad pinch (a wheel with Ctrl). Once zoomed, one finger or the
  // mouse drags the plan. Labels follow while it moves and are fitted to the new size when it stops.
  const [zoom, setZoom] = useState(1);
  const readZoom = useCallback(() => setZoom(view.current?.zoom() ?? 1), []);
  useEffect(() => setZoom(1), [floor]);
  const fingers = useRef(new Map<number, { x: number; y: number }>());
  const moved = useRef(false);
  const lastTap = useRef<{ at: number; x: number; y: number } | null>(null);
  const local = (e: { clientX: number; clientY: number }) => {
    const box = wrap.current!.getBoundingClientRect();
    return { x: e.clientX - box.left, y: e.clientY - box.top };
  };
  const zoomBy = (factor: number, x?: number, y?: number) => {
    view.current?.zoomBy(factor, x, y);
    view.current?.settle();
    readZoom();
  };

  const onPointerDown = (e: React.PointerEvent) => {
    if (e.pointerType === "mouse" && (e.button !== 0 || (view.current?.zoom() ?? 1) <= 1)) return;
    const first = fingers.current.size === 0;
    fingers.current.set(e.pointerId, local(e));
    if (!first) return;
    moved.current = false;
    const start = local(e);
    const move = (ev: PointerEvent) => {
      if (!fingers.current.has(ev.pointerId)) return;
      if (ev.buttons === 0) return up(ev);
      const prev = [...fingers.current.values()];
      const now = local(ev);
      fingers.current.set(ev.pointerId, now);
      const pts = [...fingers.current.values()];
      if (pts.length >= 2 && prev.length >= 2) {
        const [a, b] = [prev[0]!, prev[1]!];
        const [c, d] = [pts[0]!, pts[1]!];
        const was = Math.hypot(a.x - b.x, a.y - b.y);
        const is = Math.hypot(c.x - d.x, c.y - d.y);
        const mid = { x: (c.x + d.x) / 2, y: (c.y + d.y) / 2 };
        if (was > 0) view.current?.zoomBy(is / was, mid.x, mid.y);
        view.current?.panBy(mid.x - (a.x + b.x) / 2, mid.y - (a.y + b.y) / 2);
        moved.current = true;
      } else if (pts.length === 1 && (view.current?.zoom() ?? 1) > 1) {
        const was = prev[0]!;
        if (!moved.current && Math.hypot(now.x - start.x, now.y - start.y) < 6) return;
        moved.current = true;
        view.current?.panBy(now.x - was.x, now.y - was.y);
      }
    };
    const up = (ev: PointerEvent) => {
      if (!fingers.current.delete(ev.pointerId) || fingers.current.size > 0) return;
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", up);
      if (moved.current) {
        // The click that follows this release is skipped, and only that one.
        setTimeout(() => (moved.current = false), 0);
        view.current?.settle();
        readZoom();
        lastTap.current = null;
        return;
      }
      if (ev.type !== "pointerup" || ev.pointerType !== "touch") return;
      const at = local(ev);
      const tap = lastTap.current;
      if (tap && ev.timeStamp - tap.at < DOUBLE_TAP.ms && Math.hypot(at.x - tap.x, at.y - tap.y) < DOUBLE_TAP.px) {
        lastTap.current = null;
        if ((view.current?.zoom() ?? 1) > 1) {
          view.current?.reset();
          readZoom();
        } else zoomBy(ZOOM_STEP * ZOOM_STEP, at.x, at.y);
      } else lastTap.current = { at: ev.timeStamp, ...at };
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", up);
  };

  useEffect(() => {
    const node = wrap.current;
    if (!node) return;
    let quiet = 0;
    const onWheel = (e: WheelEvent) => {
      if (!e.ctrlKey) return;
      e.preventDefault();
      const box = node.getBoundingClientRect();
      view.current?.zoomBy(Math.exp(-e.deltaY * 0.01), e.clientX - box.left, e.clientY - box.top);
      clearTimeout(quiet);
      quiet = window.setTimeout(() => {
        view.current?.settle();
        readZoom();
      }, 150);
    };
    node.addEventListener("wheel", onWheel, { passive: false });
    return () => {
      clearTimeout(quiet);
      node.removeEventListener("wheel", onWheel);
    };
  }, [floor, flat, readZoom]);

  // Labels are measured to fit them, and their size changes once the app's font has loaded.
  useEffect(() => {
    let live = true;
    void document.fonts?.ready.then(() => live && view.current && moveLabels(false));
    return () => {
      live = false;
    };
  }, [moveLabels]);

  if (flat) return <FloorMap floor={floor} selected={selected} onSelect={onSelect} className={className} />;

  const spot = (e: React.MouseEvent) => {
    const box = wrap.current!.getBoundingClientRect();
    return { x: e.clientX - box.left, y: e.clientY - box.top, box };
  };
  /** The room under the pointer is lit. */
  const hover = (id: string | undefined) => {
    if (id === hovered.current) return;
    hovered.current = id;
    view.current?.setHover(id);
  };
  const roomAt = (e: React.MouseEvent) => {
    const { x, y } = spot(e);
    const id = view.current?.pick(x, y);
    return floor.spaces.find((s) => s.id === id);
  };

  return (
    <div
      ref={wrap}
      role="group"
      aria-label={`Plan of ${floor.title}`}
      // Whole, the plan lets the page scroll under a finger; zoomed, a finger drags the plan instead.
      className={clsx("relative overflow-hidden select-none", zoom > 1 ? "touch-none" : "touch-pan-y", className)}
      onPointerDown={onPointerDown}
      onClickCapture={(e) => {
        // A drag or pinch that ends over a room does not choose it.
        if (moved.current) e.stopPropagation();
      }}
      onPointerMove={(e) => {
        const { x, y, box } = spot(e);
        const id = view.current?.pick(x, y);
        hover(id);
        wrap.current!.style.cursor = id ? "pointer" : "";
        if (e.pointerType !== "touch" && !matchMedia("(prefers-reduced-motion: reduce)").matches) view.current?.look((x / box.width) * 2 - 1, (y / box.height) * 2 - 1);
      }}
      onPointerLeave={() => {
        hover(undefined);
        view.current?.look();
      }}
      onClick={(e) => {
        const space = roomAt(e);
        if (space) onSelect(space);
      }}
    >
      <canvas key={floor.id} ref={canvas} className="absolute inset-0 size-full" aria-hidden />
      <div className={clsx("pointer-events-none absolute inset-0", !placed && "invisible")}>
        {floor.spaces.map((space) => {
          const ref = (el: HTMLElement | null) => {
            if (el) labels.current.set(space.id, el);
            else labels.current.delete(space.id);
          };
          if (space.kind === "other") {
            return (
              <span key={space.id} ref={ref} aria-hidden className="absolute top-0 left-0 text-[11px] leading-none whitespace-nowrap text-ink-3 will-change-transform">
                {space.label}
              </span>
            );
          }
          const on = space.id === selected;
          return (
            <button
              key={space.id}
              ref={ref}
              type="button"
              aria-pressed={on}
              aria-label={spaceName(floor, space)}
              onClick={(e) => {
                e.stopPropagation();
                onSelect(space);
              }}
              onFocus={() => {
                hover(space.id);
                view.current?.show(space.at);
              }}
              onBlur={() => hover(undefined)}
              className={clsx(
                "pointer-events-auto absolute top-0 left-0 flex cursor-pointer items-baseline gap-[0.3em] rounded-md px-0.5 text-[13px] leading-none whitespace-nowrap will-change-transform active:opacity-60",
                "data-[layout=stack]:flex-col data-[layout=stack]:items-center data-[layout=stack]:gap-0",
                "data-tag:z-10 data-tag:rounded data-tag:px-1 data-tag:py-0.5 data-tag:shadow-sm data-tag:ring-1 data-tag:ring-line",
                // The chosen room's label is the same size and weight as the rest, and its pin sits outside it, so a click moves nothing.
                "font-semibold",
                on ? "text-brand-ink data-tag:bg-brand" : "text-ink data-tag:bg-surface",
              )}
            >
              <span data-letters className={clsx("relative text-[0.75em] font-medium tracking-wide", on ? "text-brand-ink" : "text-ink-2")}>
                {on && <MapPin className="absolute top-1/2 right-full mr-[0.15em] size-[1.15em] -translate-y-1/2" aria-hidden />}
                {KINDS[space.kind].short}
              </span>
              <span data-number className="tabular-nums">
                {space.label}
              </span>
            </button>
          );
        })}
      </div>
      <div
        className="absolute right-2 bottom-2 z-20 flex flex-col gap-1"
        onClick={(e) => e.stopPropagation()}
        onPointerDown={(e) => e.stopPropagation()}
      >
        <IconButton label="Zoom in" className="border border-line bg-surface shadow-sm" disabled={zoom >= 4.99} onClick={() => zoomBy(ZOOM_STEP)}>
          <Plus className="size-4" />
        </IconButton>
        <IconButton label="Zoom out" className="border border-line bg-surface shadow-sm" disabled={zoom <= 1} onClick={() => zoomBy(1 / ZOOM_STEP)}>
          <Minus className="size-4" />
        </IconButton>
        {zoom > 1 && (
          <IconButton
            label="Show the whole floor"
            className="border border-line bg-surface shadow-sm"
            onClick={() => {
              view.current?.reset();
              readZoom();
            }}
          >
            <Expand className="size-4" />
          </IconButton>
        )}
      </div>
    </div>
  );
}
