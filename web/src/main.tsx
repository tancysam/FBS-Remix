import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { KEEPALIVE_MINUTES } from "../../src/config.js";
import { startKeepAlive } from "../../src/keepalive.js";
import { App } from "./App";
import css from "./index.css?inline";
import { ApiError, client, keys } from "./lib/api";
import { LINK_ATTR, LINK_KEY, ROUTE, onBoardShown } from "./lib/host";
import { sgtNow } from "./lib/time";
import { trackInput } from "./lib/input";
import { keepLinksInFrame, lastPlace } from "./lib/route";
import { KitProvider } from "./ui/kit";


const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      refetchOnWindowFocus: false,
      // Retrying cannot fix a signed-out session or a bad request, and FBS is slow enough already.
      retry: (failures, error) => failures < 1 && error instanceof ApiError && (error.code === "network" || error.code === "fbs"),
    },
  },
});

/** Applies the saved theme before first paint, so the board never flashes the wrong one. */
function applyTheme(): void {
  try {
    const t = JSON.parse(localStorage.getItem("fbs.theme") ?? '"system"') as string;
    const dark = t === "dark" || (t === "system" && matchMedia("(prefers-color-scheme: dark)").matches);
    document.documentElement.classList.toggle("dark", dark);
    document.documentElement.dataset["theme"] = dark ? "dark" : "light";
  } catch {
    // keep the light theme
  }
}

/**
 * The frame has no address of its own, so a reload would lose the place. A link to the FBSM
 * page that ends in a board route opens there; otherwise the last place in this tab comes back.
 */
function restoreRoute(): void {
  try {
    // A link in the page's address is followed once, so a reload keeps the place reached since.
    const follow = (): string => {
      // FBSM may rewrite its address while it starts, so the fragment it opened with is kept on the frame too.
      const now = window.parent.location.hash;
      const linked = ROUTE.test(now) ? now : (window.frameElement?.getAttribute(LINK_ATTR) ?? "");
      if (!ROUTE.test(linked) || linked === sessionStorage.getItem(LINK_KEY)) return "";
      sessionStorage.setItem(LINK_KEY, linked);
      return linked;
    };
    // lib/route.ts remembers the place on every page, and drops a date chosen on an earlier day.
    const start = follow() || lastPlace();
    if (!window.location.hash && ROUTE.test(start)) window.location.hash = start;
    window.parent.addEventListener("hashchange", () => {
      const next = follow();
      if (next) window.location.hash = next;
    });
  } catch {
    // storage is blocked; the board still works, it just starts on the room finder
  }
}

/** Starts the board in this document. Call it once, inside the board's frame. */
export function mount(root: HTMLElement): void {
  // Earlier versions stored these once for every account. The entries have no owner to migrate, so they go;
  // suggestions are now kept per account (features/booking/BookingRecents.tsx).
  try {
    localStorage.removeItem("fbs.purposes");
    localStorage.removeItem("fbs.cobookers");
  } catch {
    // Storage can be blocked. The booking forms then keep suggestions for this visit only.
  }
  const style = document.createElement("style");
  // The first statement fixes the layer order: the kit's control styles sit above Tailwind's reset and below its utilities.
  style.textContent = `@layer properties, theme, base, kit, components, utilities;${css}`;
  document.head.append(style);
  applyTheme();
  trackInput();
  restoreRoute();
  keepLinksInFrame();
  client.onSessionEnded = (error) => {
    const { today, nowIndex } = sgtNow();
    queryClient.setQueryData(keys.session, { signedIn: false, message: error.message, today, nowIndex });
  };
  startKeepAlive(client, { intervalMs: KEEPALIVE_MINUTES * 60_000 });
  // Coming back from the FBSM page usually means the sign-in state changed.
  onBoardShown(() => {
    window.focus();
    client.resumeSession();
    void queryClient.invalidateQueries({ queryKey: keys.session });
  });
  createRoot(root).render(
    <StrictMode>
      <QueryClientProvider client={queryClient}>
        <KitProvider>
          <App />
        </KitProvider>
      </QueryClientProvider>
    </StrictMode>,
  );
}
