import clsx from "clsx";
import { durationLabel, indexToTime } from "../../lib/time";
import type { Leg } from "./model";

/** Rooms back to back, as numbered steps: which room, and from when to when. */
export function ChainSteps({ legs, className }: { legs: Leg[]; className?: string }) {
  return (
    <ol aria-label="Rooms back to back" className={clsx("flex flex-col gap-1.5 text-left", className)}>
      {legs.map((leg, i) => (
        <li key={leg.roomId + leg.from} className="flex items-center gap-3 rounded-control border border-line bg-surface px-3 py-2">
          <span aria-hidden className="grid size-6 shrink-0 place-items-center rounded-full bg-brand-soft text-[12px] font-semibold text-brand">
            {i + 1}
          </span>
          <span className="min-w-0 flex-1 font-medium break-words text-ink">{leg.roomName}</span>
          <span className="shrink-0 text-right text-[13px] text-ink-2 tabular-nums">
            {indexToTime(leg.from)} to {indexToTime(leg.to)}
            <span className="block text-[12px] text-ink-3">{durationLabel(leg.to - leg.from)}</span>
          </span>
        </li>
      ))}
    </ol>
  );
}
