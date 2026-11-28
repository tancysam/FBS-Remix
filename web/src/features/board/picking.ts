import { type FocusEvent, type KeyboardEvent, type MouseEvent, type PointerEvent, type RefObject, useEffect, useRef } from "react";
import { useTouchHold } from "../../lib/hold";

type Run = { from: number; to: number };

/** The chosen time on one row. `to` is exclusive. */
export interface Pick {
  /** The row's key: the room on the board, the date in a room's week. */
  key: string;
  from: number;
  to: number;
}

export interface SlotPicking {
  host: RefObject<HTMLDivElement | null>;
  hostNode: HTMLDivElement | null;
  /** Each row carries `data-<rowAttr>` with its key, and a `[data-track]` holding its slots. */
  rowAttr: "room" | "date";
  first: number;
  last: number;
  rowCount: number;
  selection: Pick | null;
  /** Half hours a click selects. */
  pickSlots: number;
  /** The free stretch around this half hour, or nothing when it cannot be chosen. */
  freeRun: (key: string, index: number) => Run | undefined;
  /** How much of a free stretch may be chosen with `anchor` held fixed, such as a daily allowance. All of it by default. */
  limit?: (key: string, run: Run, anchor: number) => Run | undefined;
  onPick: (pick: Pick) => void;
  /** Told when a drag over the slots starts and ends. */
  onDragging?: (dragging: boolean) => void;
}

/**
 * Choosing time on a board of rows by half hour, shared by the board and a room's week so both behave the same. A
 * mouse drags across free time at once. A finger or pen scrolls instead, so for them a drag starts only after a hold
 * (lib/hold.ts), and a tap beside the chosen time on the same free stretch stretches it there. The ends of the chosen
 * time can be taken by any pointer. Arrow keys move between slots, Enter chooses one, and Shift with an arrow
 * changes the length. The rows are one Tab stop, on a free slot when there is one.
 */
export function useSlotPicking(o: SlotPicking) {
  const { host, hostNode, rowAttr, selection, pickSlots, freeRun, onPick } = o;
  // A drag's listeners outlive the render that started them, and the hours can widen while days or rooms load, so
  // the pointer is always measured against the hours on screen now.
  const hours = useRef({ first: o.first, last: o.last });
  hours.current = { first: o.first, last: o.last };
  const drag = useRef<{ key: string; anchor: number; run: Run; track: HTMLElement; moved: boolean; from: number; to: number } | null>(null);
  const skipClick = useRef(false);
  const holdTouch = useTouchHold(hostNode);

  const runAt = (key: string, anchor: number) => {
    const run = freeRun(key, anchor);
    return run && (o.limit ? o.limit(key, run, anchor) : run);
  };
  const pick = (key: string, from: number, to: number) => onPick({ key, from, to });
  const rowKey = (el: Element | null | undefined) => el?.closest<HTMLElement>(`[data-${rowAttr}]`)?.dataset[rowAttr];

  const indexAt = (track: HTMLElement, clientX: number) => {
    const { first, last } = hours.current;
    const rect = track.getBoundingClientRect();
    return first + Math.floor(((clientX - rect.left) / rect.width) * (last - first));
  };

  /** A click or Enter on a free slot selects the wanted duration from there, or as much of it as is free. */
  const selectFrom = (key: string, index: number) => {
    const run = runAt(key, index);
    if (run) pick(key, index, Math.min(index + pickSlots, run.to));
  };

  /**
   * A tap beside the chosen time, on the same free stretch, stretches the choice to it, so a phone can choose a
   * length with two taps. Anywhere else, a tap starts again there.
   */
  const tapAt = (key: string, index: number) => {
    const run = freeRun(key, index);
    const s = selection;
    if (run && s?.key === key && s.from >= run.from && s.to <= run.to && (index < s.from || index >= s.to)) {
      const bounds = runAt(key, index < s.from ? s.to - 1 : s.from);
      if (bounds) pick(key, Math.max(bounds.from, Math.min(index, s.from)), Math.min(bounds.to, Math.max(index + 1, s.to)));
    } else selectFrom(key, index);
  };

  /** Moves the dragged end to the slot under the pointer, inside the free stretch the drag started on. */
  const dragTo = (clientX: number) => {
    const d = drag.current;
    if (!d) return;
    const { first, last } = hours.current;
    const at = Math.max(d.run.from, first, Math.min(d.run.to - 1, last - 1, indexAt(d.track, clientX)));
    if (at !== d.anchor) d.moved = true;
    const from = Math.min(d.anchor, at);
    const to = Math.max(d.anchor, at) + 1;
    if (from === d.from && to === d.to) return;
    d.from = from;
    d.to = to;
    pick(d.key, from, to);
  };

  /** Ends a drag. `still` runs when the pointer never moved, which makes the press a click or a tap. */
  const endDrag = (still?: (d: NonNullable<typeof drag.current>) => void) => {
    const d = drag.current;
    drag.current = null;
    o.onDragging?.(false);
    if (!d) return;
    if (!d.moved) still?.(d);
    skipClick.current = true;
    setTimeout(() => (skipClick.current = false), 0);
    d.track.querySelector<HTMLElement>(`[data-col="${d.anchor}"]`)?.focus({ preventScroll: true });
  };

  const onPointerDown = (e: PointerEvent<HTMLDivElement>) => {
    // A slot focused by a click must not draw the keyboard focus ring around the selection.
    e.currentTarget.dataset["pointer"] = "";
    if (e.button !== 0) return;
    const touch = e.pointerType !== "mouse";
    const target = e.target as HTMLElement;
    const key = rowKey(target);
    const track = target.closest<HTMLElement>(`[data-${rowAttr}]`)?.querySelector<HTMLElement>("[data-track]");
    if (!key || !track) return;
    const handle = selection?.key === key ? target.closest<HTMLElement>("[data-handle]")?.dataset["handle"] : undefined;
    const cell = target.closest<HTMLElement>("[data-free]");
    let anchor: number;
    // Dragging an edge keeps the opposite edge fixed.
    if (handle && selection) anchor = handle === "start" ? selection.to - 1 : selection.from;
    else if (cell) anchor = indexAt(track, e.clientX);
    else return;
    const run = runAt(key, anchor);
    if (!run) return;

    if (touch && !handle) {
      holdTouch(e.nativeEvent, cell!, {
        start: () => {
          drag.current = { key, anchor, run, track, moved: false, from: anchor, to: anchor + 1 };
          o.onDragging?.(true);
          pick(key, anchor, anchor + 1);
        },
        move: dragTo,
        end: () => endDrag(),
      });
      return;
    }

    e.preventDefault();
    const held = handle && selection ? { from: selection.from, to: selection.to } : { from: anchor, to: anchor + 1 };
    // A mouse on an edge is dragging from the first pixel; a finger on a knob may still be tapping the slot under it.
    drag.current = { key, anchor, run, track, moved: Boolean(handle) && !touch, ...held };
    o.onDragging?.(true);
    if (!handle) pick(key, anchor, anchor + 1);

    // Opening the booking panel resizes the columns under a still pointer, so only real movement counts as a drag.
    const { clientX: downX, clientY: downY } = e;
    let lastX = downX;
    const move = (ev: globalThis.PointerEvent) => {
      const d = drag.current;
      if (!d) return;
      if (ev.buttons === 0) return up();
      lastX = ev.clientX;
      if (!d.moved && Math.abs(ev.clientX - downX) < 5 && Math.abs(ev.clientY - downY) < 5) return;
      dragTo(ev.clientX);
    };
    const up = () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", up);
      endDrag((d) => {
        if (!handle) return selectFrom(d.key, d.anchor);
        // A tap on a knob is a tap on the slot beneath it, unless that slot is already chosen.
        const at = indexAt(d.track, lastX);
        if (at < d.from || at >= d.to) tapAt(d.key, at);
      });
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", up);
  };

  // Touch taps and the keyboard arrive here; mouse clicks were already handled as a drag.
  const onClick = (e: MouseEvent<HTMLDivElement>) => {
    if (skipClick.current) return;
    const cell = (e.target as HTMLElement).closest<HTMLElement>("[data-free]");
    const key = rowKey(cell);
    if (!cell || !key) return;
    const index = Number(cell.dataset["col"]);
    // Enter or Space chooses from that half hour; Shift and the arrows make it longer.
    if (e.detail === 0) selectFrom(key, index);
    else tapAt(key, index);
  };

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    // A modifier on its own, such as the start of a screenshot shortcut, is not keyboard use of the board.
    if (!["Shift", "Meta", "Control", "Alt"].includes(e.key)) delete e.currentTarget.dataset["pointer"];
    const el = (e.target as HTMLElement).closest<HTMLElement>("[data-nav]");
    const node = host.current;
    if (!el || !node) return;
    const r = Number(el.dataset["row"]);
    const inRow = () => [...node.querySelectorAll<HTMLElement>(`[data-nav][data-row="${r}"]`)].sort((a, b) => Number(a.dataset["col"]) - Number(b.dataset["col"]));
    if (e.key === "Home" || e.key === "End") {
      e.preventDefault();
      (e.key === "Home" ? inRow()[0] : inRow().at(-1))?.focus();
      return;
    }
    if (!e.key.startsWith("Arrow")) return;
    e.preventDefault();
    const c = Number(el.dataset["col"]);
    const horizontal = e.key === "ArrowLeft" || e.key === "ArrowRight";
    const step = e.key === "ArrowRight" || e.key === "ArrowDown" ? 1 : -1;

    if (e.shiftKey && horizontal && selection && rowKey(el) === selection.key) {
      // Shift+arrows resize the selection from its end, inside the free stretch it sits in.
      const run = runAt(selection.key, selection.from);
      const to = selection.to + step;
      if (run && to > selection.from && to <= run.to) pick(selection.key, selection.from, to);
      return;
    }

    let next: HTMLElement | undefined;
    if (horizontal) {
      const row = inRow();
      next = row[row.indexOf(el) + step];
    } else {
      // Up and down land on the slot closest in time, skipping rows with nothing to focus.
      for (let row = r + step; row >= 0 && row < o.rowCount && !next; row += step) {
        const options = [...node.querySelectorAll<HTMLElement>(`[data-nav][data-row="${row}"]`)];
        next = options.sort((a, b) => Math.abs(Number(a.dataset["col"]) - c) - Math.abs(Number(b.dataset["col"]) - c))[0];
      }
    }
    next?.focus();
  };

  // The rows are one Tab stop; arrow keys move inside them. The stop is a free slot as soon as one has loaded.
  useEffect(() => {
    const node = host.current;
    if (!node) return;
    const current = node.querySelector<HTMLElement>('[data-nav][tabindex="0"]');
    if (current?.hasAttribute("data-free") || (current && node.contains(document.activeElement))) return;
    const next = node.querySelector<HTMLElement>("[data-free]") ?? current ?? node.querySelector<HTMLElement>("[data-nav]");
    if (next && next !== current) {
      current?.setAttribute("tabindex", "-1");
      next.setAttribute("tabindex", "0");
    }
  });

  const onFocus = (e: FocusEvent<HTMLDivElement>) => {
    const el = (e.target as HTMLElement).closest<HTMLElement>("[data-nav]");
    if (!el) return;
    host.current?.querySelectorAll('[data-nav][tabindex="0"]').forEach((other) => other !== el && other.setAttribute("tabindex", "-1"));
    el.setAttribute("tabindex", "0");
  };

  // Focus that leaves for another control and later comes back by Tab shows the ring again.
  const onBlur = (e: FocusEvent<HTMLDivElement>) => {
    if (e.relatedTarget && !e.currentTarget.contains(e.relatedTarget as Node)) delete e.currentTarget.dataset["pointer"];
  };

  return { onPointerDown, onClick, onKeyDown, onFocus, onBlur };
}
