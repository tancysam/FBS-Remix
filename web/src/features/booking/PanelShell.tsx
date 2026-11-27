import clsx from "clsx";
import { X } from "lucide-react";
import type { ReactNode } from "react";
import { type PanelMode, PANEL_WIDTH } from "../../lib/layout";
import { IconButton } from "../../ui/kit";

const PLACE: Record<PanelMode, string> = {
  docked: "drawer shrink-0 border-l",
  // Over the right of the board alone, below the filters, which keeps its width; BoardPage puts it in the
  // board's `relative` area and gives the board as much more room to scroll (Grid's `endInset`).
  drawer: "drawer absolute inset-y-0 right-0 max-w-full border-l shadow-pop",
  sheet: "sheet fixed inset-x-0 bottom-0 max-h-[88dvh] rounded-t-surface border-t pb-[env(safe-area-inset-bottom)] shadow-pop",
};

/**
 * The frame both booking panels share: placed by `mode` (lib/layout.ts), with a header that closes it and a body that
 * scrolls on its own. Escape anywhere inside closes it too.
 */
export function PanelShell({ mode, label, header, footer, onClose, children, ...data }: {
  mode: PanelMode;
  label: string;
  /** What is being booked, beside the close button. */
  header: ReactNode;
  footer?: ReactNode;
  onClose: () => void;
  children: ReactNode;
  "data-tour"?: string;
  "data-done"?: string;
}) {
  return (
    <aside
      aria-label={label}
      {...data}
      onKeyDown={(e) => e.key === "Escape" && onClose()}
      className={clsx("z-40 flex flex-col border-line bg-surface", PLACE[mode])}
      style={mode === "sheet" ? undefined : { width: PANEL_WIDTH }}
    >
      <header className="flex items-start gap-3 border-b border-line px-4 py-3">
        <div className="min-w-0 flex-1">{header}</div>
        <IconButton label="Close booking panel (Esc)" onClick={onClose}>
          <X className="size-4" />
        </IconButton>
      </header>
      <div className="scroll-thin min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 py-4">{children}</div>
      {footer && <footer className="flex flex-col gap-2 border-t border-line px-4 py-3">{footer}</footer>}
    </aside>
  );
}
