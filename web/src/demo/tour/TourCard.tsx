import type { CSSProperties, KeyboardEventHandler, Ref } from "react";
import clsx from "clsx";
import { Check, CornerDownRight } from "lucide-react";
import { Button } from "../../ui/kit";
import { TOUR_UI } from "./copy";

/**
 * The look of the tour. Two pieces, both presentational: the card beside the spotlit control, and the
 * practice-mode strip across the top. `Tour.tsx` decides where the card goes and what it says; this file
 * decides how it looks. Keep the props as they are, so the engine and the look can change separately.
 */

export type CardSide = "top" | "bottom" | "left" | "right" | "inside" | "center" | "docked";

export interface TourCardProps {
  ref?: Ref<HTMLDivElement>;
  /** Position from the engine (left/top/width, or docked left/right/bottom on a phone). Apply it to the root. */
  style: CSSProperties;
  /** Which side of the spotlit control the card sits on, e.g. for a pointer nub. */
  side: CardSide;
  /** 1-based. */
  step: number;
  total: number;
  title: string;
  body: string;
  /** The invitation to try the step, if it has one. */
  tryIt?: string;
  /** Replaces `tryIt` once the person has done it. */
  done?: string;
  first: boolean;
  last: boolean;
  /** The next step is still on its way; show Next as busy. */
  busy: boolean;
  onNext: () => void;
  onBack: () => void;
  onSkip: () => void;
  /** Id for the element holding the title and text (the root's aria-describedby points at it). */
  textId: string;
  onKeyDown: KeyboardEventHandler<HTMLDivElement>;
}

const NUB: Partial<Record<CardSide, string>> = {
  bottom: "left-6 -top-[5.5px] border-t border-l",
  top: "left-6 -bottom-[5.5px] border-r border-b",
  right: "top-6 -left-[5.5px] border-b border-l",
  left: "top-6 -right-[5.5px] border-t border-r",
};

/** The root must keep: role="dialog", data-tour-card, aria-label, aria-describedby, tabIndex={-1}, ref, style, onKeyDown. */
export function TourCard(p: TourCardProps) {
  const nub = NUB[p.side];
  const action = p.done ?? p.tryIt;

  return (
    <div
      ref={p.ref}
      role="dialog"
      data-tour-card
      aria-label={TOUR_UI.label}
      aria-describedby={p.textId}
      tabIndex={-1}
      onKeyDown={p.onKeyDown}
      className="rise pointer-events-auto fixed z-[1] flex flex-col gap-3 rounded-panel border border-line bg-surface p-4 text-[13px] shadow-pop outline-none"
      style={p.style}
    >
      {nub && <span aria-hidden className={clsx("pointer-events-none absolute size-2.5 rotate-45 border-line bg-surface", nub)} />}
      <div className="flex items-center gap-1" aria-hidden>
        {Array.from({ length: p.total }, (_, i) => (
          <span
            key={i}
            className={clsx(
              "h-1 flex-1 rounded-full transition-colors",
              i + 1 === p.step ? "bg-brand" : i + 1 < p.step ? "bg-brand/40" : "bg-line",
            )}
          />
        ))}
      </div>
      <div id={p.textId} className="flex flex-col gap-1.5">
        <span className="sr-only">{TOUR_UI.counter(p.step, p.total)}</span>
        <h2 className="text-[15px] leading-snug font-semibold text-ink">{p.title}</h2>
        <p className="leading-relaxed text-ink-2">{p.body}</p>
        {action && (
          <p
            className={clsx(
              "mt-1 flex items-start gap-2 rounded-inner border px-2.5 py-2 font-medium",
              p.done ? "border-transparent bg-ok-soft text-ok" : "border-line bg-brand-soft text-ink",
            )}
          >
            {p.done ? (
              <Check className="mt-0.5 size-3.5 shrink-0" aria-hidden />
            ) : (
              <CornerDownRight className="mt-0.5 size-3.5 shrink-0 text-brand" aria-hidden />
            )}
            <span>{action}</span>
          </p>
        )}
      </div>
      <div className="flex items-center justify-between gap-2 pt-0.5">
        {!p.last ? (
          <Button variant="ghost" size="sm" onClick={p.onSkip} className="min-h-10 px-2.5 sm:min-h-8">
            {TOUR_UI.skip}
          </Button>
        ) : (
          <span />
        )}
        <div className="flex items-center gap-2">
          {!p.first && (
            <Button size="sm" disabled={p.busy} onClick={p.onBack} className="min-h-10 sm:min-h-8">
              {TOUR_UI.back}
            </Button>
          )}
          <Button variant="primary" size="sm" busy={p.busy} onClick={p.onNext} className="min-h-10 sm:min-h-8">
            {p.first ? TOUR_UI.start : p.last ? TOUR_UI.finish : TOUR_UI.next}
          </Button>
        </div>
      </div>
    </div>
  );
}
