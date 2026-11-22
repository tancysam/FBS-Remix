import { useQueryClient } from "@tanstack/react-query";
import { type KeyboardEvent as ReactKeyboardEvent, useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from "react";
import { keys } from "../../lib/api";
import { useMediaQuery } from "../../lib/hooks";
import { byKeyboard } from "../../lib/input";
import { goTo, useRoute } from "../../lib/route";
import { useMobileView } from "../../lib/store";
import { sgtNow } from "../../lib/time";
import { TOUR_COPY, type TourStepId } from "./copy";
import { demoRun, demoService, onDemoEvent } from "../sample-service";
import { DragHint } from "./DragHint";
import { type Box, COMPLETE_SELECTOR, enterParams, PHONE_QUERY, placeCard, QUICK_MS, type Size, STEPS, type StepDef, stepsFor } from "./steps";
import { closeBookingPanel, type Found, findFirst, openBookingPanel, openBookingSheet, reveal } from "./targets";
import { type CardSide, TourCard } from "./TourCard";

/** Space kept between the spotlight's edge and the thing it frames. */
const PAD = 6;
const GUTTER = 16;
/** The card's width on a laptop. On a phone it fills the screen less a gutter on each side. */
const CARD_W = 360;

const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

/** True once the step has what it points at on screen (for a step that opens the booking sheet: the sheet itself). */
const arrived = (def: StepDef) => (def.prepare === "open-sheet" ? Boolean(findFirst("booking")) : def.target === undefined || Boolean(findFirst(def.target)));

/** Does what the person would have done, if the step before was skipped, so this step has something to point at. */
function prepare(kind: "open-panel" | "open-sheet"): void {
  if (kind === "open-panel") {
    openBookingPanel();
    return;
  }
  // On a phone a chosen time is a bar first; its Continue button opens the sheet.
  if (document.querySelector('[data-tour="selected"]')) openBookingSheet();
  else openBookingPanel();
}

/**
 * Resolves true as soon as the step's target is on screen, or false after the step's wait, or when `stale()` says the
 * move was replaced. A step that can be prepared for the person keeps trying while it waits, since the board may still be
 * filling in (or taking back an earlier booking) when it first tries.
 */
async function waitFor(def: StepDef, stale: () => boolean): Promise<boolean> {
  const deadline = performance.now() + (def.wait ?? QUICK_MS);
  for (;;) {
    if (arrived(def)) return true;
    if (stale() || performance.now() >= deadline) return false;
    if (def.prepare) prepare(def.prepare);
    await sleep(120);
    if (stale()) return false;
  }
}

const sameBox = (a: Box | null, b: Box | null) => a === b || (a !== null && b !== null && a.x === b.x && a.y === b.y && a.w === b.w && a.h === b.h);

/**
 * Where the target is on screen, kept up to date. It is measured when the page scrolls or resizes, when the
 * target changes size, every frame for a moment after a step starts (things slide and scroll into place then),
 * and four times a second otherwise, which catches anything that moves it without telling us.
 */
function useTargetBox(target: StepDef["target"], step: number): Box | null {
  const [box, setBox] = useState<Box | null>(null);
  const names = useMemo(() => target, [target]);
  useEffect(() => {
    if (!names) {
      setBox(null);
      return;
    }
    let frame = 0;
    const watched = new Set<Element>();
    const observer = new ResizeObserver(() => schedule());
    const measure = () => {
      frame = 0;
      const found: Found | undefined = findFirst(names);
      // The run is measured from the board, so the board's size is what to watch.
      const want = new Set<Element>([...(found ? [found.el] : []), ...document.querySelectorAll("[data-board]")]);
      for (const el of watched) {
        if (want.has(el)) continue;
        observer.unobserve(el);
        watched.delete(el);
      }
      for (const el of want) {
        if (watched.has(el)) continue;
        observer.observe(el);
        watched.add(el);
      }
      const next = found?.box ?? null;
      setBox((prev) => (sameBox(prev, next) ? prev : next));
    };
    function schedule() {
      if (!frame) frame = requestAnimationFrame(measure);
    }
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
      observer.disconnect();
      window.removeEventListener("resize", schedule);
      window.removeEventListener("scroll", schedule, true);
    };
  }, [names, step]);
  return box;
}

const readViewport = (): Size => ({ w: document.documentElement.clientWidth, h: document.documentElement.clientHeight });

function useViewport(): Size {
  const [size, setSize] = useState(readViewport);
  useEffect(() => {
    const onResize = () =>
      setSize((prev) => {
        const next = readViewport();
        return prev.w === next.w && prev.h === next.h ? prev : next;
      });
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, []);
  return size;
}

/** True while a dialog, panel or palette that is not the tour's own card is open. The tour steps aside for it. */
function useOtherDialog(): boolean {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const check = () => setOpen(Boolean(document.querySelector('[role="dialog"]:not([data-tour-card]), [role="alertdialog"]')));
    check();
    const observer = new MutationObserver(check);
    observer.observe(document.body, { childList: true, subtree: true });
    return () => observer.disconnect();
  }, []);
  return open;
}

export function Tour({ onFinish }: { onFinish: () => void }) {
  const [phone] = useState(() => matchMedia(PHONE_QUERY).matches);
  const ids = useMemo(() => stepsFor(phone), [phone]);
  const [index, setIndex] = useState(0);
  const [busy, setBusy] = useState(false);
  /** The person did what the step asked, so it shows its "done" line. It still waits for Next. */
  const [completed, setCompleted] = useState(false);
  /** The person touched the board, so the animated hint has done its job. */
  const [hintOff, setHintOff] = useState(false);
  const id: TourStepId = ids[index]!;
  const def = STEPS[id];
  const copy = TOUR_COPY[id];
  const last = index === ids.length - 1;

  const route = useRoute();
  const [, setView] = useMobileView();
  const client = useQueryClient();
  const today = useMemo(() => sgtNow().today, []);
  const token = useRef(0);
  const cardRef = useRef<HTMLDivElement | null>(null);
  const textId = useId();

  const paused = useOtherDialog();
  const viewport = useViewport();
  // Once the step is done, what it points at can change (a booking's review gives way to its done screen).
  const box = useTargetBox(completed && def.after ? def.after : def.target, index);

  /** Ends the tour and leaves practice. It is remembered as seen however it ends. */
  const finish = useCallback(() => {
    token.current++;
    onFinish();
  }, [onFinish]);

  // A move that was still looking for its target must not land after the tour has gone.
  useEffect(
    () => () => {
      token.current++;
    },
    [],
  );

  // The practice works on one day (today, or tomorrow late in the day); the board opens on it.
  const day = useMemo(() => ({ date: demoRun().date, today }), [today]);
  useEffect(() => {
    goTo("find", { date: day.date === day.today ? undefined : day.date });
  }, [day]);

  /**
   * Moves from step `from` in direction `dir`, going to that step's page first. A step whose target does not show up
   * in time is skipped, in the direction of travel; going forward past the last step ends the tour. The card stays on
   * the current step meanwhile. Going back to a step that was tried takes back what the practice booked, so it can be tried again.
   */
  const go = useCallback(
    (from: number, dir: 1 | -1) => {
      const mine = ++token.current;
      const stale = () => token.current !== mine;
      setBusy(true);
      setCompleted(false);
      const attempt = async (i: number): Promise<void> => {
        if (i >= ids.length) return finish();
        if (i < 0) return setBusy(false);
        const next = STEPS[ids[i]!];
        // The panel the practice opened is put away on the way out, so it cannot cover the steps that follow.
        // Going from one panel step to the next keeps it.
        if (STEPS[ids[from]!].panel && !next.panel) closeBookingPanel();
        if (dir < 0 && next.fresh && demoService().world.undoNewBookings()) {
          for (const queryKey of [["schedule"], ["bookings"], keys.session]) void client.invalidateQueries({ queryKey });
        }
        goTo(next.page, enterParams(next, day));
        if (phone && next.view) setView(next.view);
        if (next.target && !(await waitFor(next, stale))) {
          if (stale()) return;
          return attempt(i + dir);
        }
        if (stale()) return;
        setIndex(i);
        setBusy(false);
      };
      void attempt(from + dir);
    },
    [ids, phone, setView, finish, client, day],
  );
  const next = () => (last ? finish() : go(index, 1));
  const back = () => index > 0 && go(index, -1);

  // Crossing the phone breakpoint ends the tour: its steps point at this layout.
  const isPhone = useMediaQuery(PHONE_QUERY);
  useEffect(() => {
    if (isPhone !== phone) finish();
  }, [isPhone, phone, finish]);

  // If the person, or a link, takes the practice to another page than the step's, it goes back.
  useEffect(() => {
    if (busy || route.page === def.page) return;
    goTo(def.page, enterParams(def, day));
  }, [busy, route.page, def, day]);

  // A step that is tried for real is done when its result shows: a panel, a screen, or the practice service's word.
  useEffect(() => {
    const want = def.advanceOn;
    if (!want || busy) return;
    if (want === "answered") return onDemoEvent((event) => event === "answered" && setCompleted(true));
    const selector = COMPLETE_SELECTOR[want];
    let was = Boolean(document.querySelector(selector));
    const check = () => {
      const now = Boolean(document.querySelector(selector));
      if (now && !was) setCompleted(true);
      was = now;
    };
    const observer = new MutationObserver(check);
    observer.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ["data-done", "aria-pressed"] });
    return () => observer.disconnect();
  }, [def.advanceOn, index, busy]);

  // Nothing moves on by itself: a step stays until the person presses Next or Back, even once it is done or its
  // target has gone (a closed panel), so there is always time to read the card.

  // Each step brings its target into view and puts focus on the card, which is how it is announced.
  useEffect(() => {
    const found = def.target ? findFirst(def.target) : undefined;
    if (found) reveal(found, byKeyboard() || matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth");
  }, [index, def.target]);
  useEffect(() => {
    if (paused) return;
    cardRef.current?.focus({ preventScroll: true });
    // The first card appears while the app behind it is swapping for the practice copy, which can take focus back a moment later.
    if (index !== 0) return;
    const timer = setTimeout(() => !cardRef.current?.contains(document.activeElement) && cardRef.current?.focus({ preventScroll: true }), 120);
    return () => clearTimeout(timer);
  }, [index, paused]);

  // Esc with nothing focused (after a click on the page) ends the tour too. Focus on the card is handled by the card.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !paused && (!document.activeElement || document.activeElement === document.body)) finish();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [paused, finish]);

  // Keys pressed on the card belong to the card: the board's own keys must not also run.
  const onCardKey = (e: ReactKeyboardEvent) => {
    e.stopPropagation();
    if (e.altKey || e.ctrlKey || e.metaKey) return;
    if (e.key === "Escape") {
      e.preventDefault();
      finish();
    } else if (e.key === "ArrowRight" && !last && !busy) {
      e.preventDefault();
      next();
    } else if (e.key === "ArrowLeft" && index > 0 && !busy) {
      e.preventDefault();
      back();
    }
  };

  const cardHeight = useCardHeight(cardRef, paused ? -1 : index);

  // On a phone the card is docked at the bottom, where the toasts are. They are lifted over it while the tour shows.
  const dockedBelow = phone && def.placement !== "top" && !paused;
  useEffect(() => {
    const toaster = document.querySelector<HTMLElement>(".k-toaster");
    if (!toaster || !dockedBelow) return;
    const top = cardRef.current?.getBoundingClientRect().top;
    if (top === undefined) return;
    toaster.style.setProperty("--toast-offset", `${Math.round(window.innerHeight - top + 8)}px`);
    return () => void toaster.style.removeProperty("--toast-offset");
  }, [dockedBelow, cardHeight, index, viewport.h]);
  const stopHint = useCallback(() => setHintOff(true), []);
  if (paused) return null;

  const hole: Box | null = box && { x: box.x - PAD, y: box.y - PAD, w: box.w + PAD * 2, h: box.h + PAD * 2 };

  // On a laptop the card sits beside the target. On a phone it is docked, above the bottom bar or under the header.
  let cardStyle: React.CSSProperties;
  let side: CardSide;
  if (phone) {
    const navTop = findFirst("bottom-nav")?.box.y ?? viewport.h;
    const headerBottom = document.querySelector("header")?.getBoundingClientRect().bottom ?? 0;
    cardStyle = def.placement === "top" ? { left: GUTTER, right: GUTTER, top: headerBottom + 8 } : { left: GUTTER, right: GUTTER, bottom: viewport.h - navTop + 8 };
    side = "docked";
  } else {
    const width = Math.min(CARD_W, viewport.w - GUTTER * 2);
    const spot = placeCard(hole, { w: width, h: cardHeight }, viewport, def.placement);
    cardStyle = { left: spot.x, top: spot.y, width };
    side = spot.side;
  }

  const blocker = (x: number, y: number, w: number, h: number, key: string) => (
    <div
      key={key}
      aria-hidden
      className="pointer-events-auto fixed"
      style={{ left: x, top: y, width: Math.max(w, 0), height: Math.max(h, 0) }}
      // A click on the dim area does nothing, and does not take focus off the card.
      onMouseDown={(e) => e.preventDefault()}
    />
  );
  const blockers = !hole
    ? [blocker(0, 0, viewport.w, viewport.h, "all")]
    : [
        blocker(0, 0, viewport.w, hole.y, "top"),
        blocker(0, hole.y + hole.h, viewport.w, viewport.h - hole.y - hole.h, "bottom"),
        blocker(0, hole.y, hole.x, hole.h, "left"),
        blocker(hole.x + hole.w, hole.y, viewport.w - hole.x - hole.w, hole.h, "right"),
        ...(def.interactive ? [] : [blocker(hole.x, hole.y, hole.w, hole.h, "hole")]),
      ];

  return (
    <div className="pointer-events-none fixed inset-0 z-[45]">
      {/* The dim is the spotlight's shadow, so the hole keeps rounded corners. With no target it shrinks to a point and dims everything.
          The hole moves to the next target in one frame. Gliding it would move its corner while its size had already changed,
          which lights up whatever lies between the two targets for a moment. */}
      <div
        aria-hidden
        className={["tour-fade fixed top-0 left-0 rounded-panel shadow-[0_0_0_200vmax] shadow-black/50 outline-brand", hole ? "outline-2" : "outline-0"].join(" ")}
        style={{
          width: hole?.w ?? 0,
          height: hole?.h ?? 0,
          transform: `translate(${hole?.x ?? viewport.w / 2}px, ${hole?.y ?? viewport.h / 2}px)`,
        }}
      />
      {blockers}
      {def.hint && !hintOff && !completed && !busy && box && <DragHint phone={def.hint === "tap"} onTouch={stopHint} />}
      <TourCard
        key={index}
        ref={cardRef}
        style={cardStyle}
        side={side}
        step={index + 1}
        total={ids.length}
        title={copy.title}
        body={copy.body}
        tryIt={copy.tryIt}
        done={completed ? copy.done : undefined}
        first={index === 0}
        last={last}
        busy={busy}
        onNext={next}
        onBack={back}
        onSkip={finish}
        textId={textId}
        onKeyDown={onCardKey}
      />
    </div>
  );
}

/** The card's height, so it can be kept on screen. It is measured before the first paint, so it does not jump. */
function useCardHeight(ref: React.RefObject<HTMLElement | null>, step: number): number {
  const [height, setHeight] = useState(220);
  useLayoutEffect(() => {
    const node = ref.current;
    if (!node) return;
    const read = () => setHeight((prev) => (prev === node.offsetHeight ? prev : node.offsetHeight));
    read();
    const observer = new ResizeObserver(read);
    observer.observe(node);
    return () => observer.disconnect();
  }, [ref, step]);
  return height;
}
