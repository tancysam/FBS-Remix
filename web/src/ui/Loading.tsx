import type { ReactNode } from "react";
import { DoorCat } from "./DoorCat";

/** The wait screen: the door and the cat, what is going on, and a line of detail. The text is announced; the animation is not. */
export function Loading({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div role="status" aria-live="polite" className="mx-auto my-auto flex max-w-md flex-col items-center gap-3 px-6 py-10 text-center">
      <DoorCat className="h-20 sm:h-24" />
      <p className="text-base font-semibold text-ink">{title}</p>
      {children && <div className="text-ink-2">{children}</div>}
    </div>
  );
}
