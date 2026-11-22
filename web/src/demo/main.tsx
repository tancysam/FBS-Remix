/**
 * The demo page packaged with the extension (`demo.html`): the whole app on made-up data (`sample-service.ts`), for
 * anyone without an SMU account, Chrome Web Store reviewers among them. Built by `extension/vite.demo.config.ts`,
 * which swaps FBS for the sample service at build time, so this page has no code that reaches SMU. Nothing in the
 * board imports this folder.
 */
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { StrictMode, useCallback, useState } from "react";
import { createRoot } from "react-dom/client";
import { App } from "../App";
import css from "../index.css?inline";
import { trackInput } from "../lib/input";
import { keepLinksInFrame, navigate } from "../lib/route";
import { KitProvider } from "../ui/kit";
import { demoFilters } from "./fixtures";
import { Tour } from "./tour/Tour";
import tourCss from "./tour/tour.css?inline";
import { FBS_URL } from "./host";

/** The board's saved theme, as in `src/main.tsx`; the demo page keeps its own copy in the extension's storage. */
function applyTheme(): void {
  let dark = matchMedia("(prefers-color-scheme: dark)").matches;
  try {
    const t = JSON.parse(localStorage.getItem("fbs.theme") ?? '"system"') as string;
    if (t !== "system") dark = t === "dark";
  } catch {
    // follow the system
  }
  document.documentElement.classList.toggle("dark", dark);
  document.documentElement.dataset["theme"] = dark ? "dark" : "light";
}

function DemoBoard() {
  const [touring, setTouring] = useState(true);
  const finish = useCallback(() => setTouring(false), []);
  return (
    <div className="flex h-full flex-col bg-bg">
      <Banner touring={touring} />
      <div className="min-h-0 flex-1"><App /></div>
      {touring && <Tour onFinish={finish} />}
    </div>
  );
}

function Banner({ touring }: { touring: boolean }) {
  return (
    <div role="note" className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1 border-b border-line bg-brand-soft px-4 py-2 text-center text-sm text-ink">
      <span>
        <strong className="font-semibold">Demo with sample rooms.</strong> Nothing here is sent to SMU. Bookings are pretend and are gone when you reload.
      </span>
      {!touring && <button type="button" className="font-medium text-brand underline" onClick={() => location.reload()}>Replay the tour</button>}
      <a
        href={FBS_URL}
        target="_blank"
        rel="noopener"
        className="rounded-inner font-medium text-brand underline underline-offset-2 hover:text-ink active:opacity-70"
      >
        Open the real FBS
      </a>
    </div>
  );
}

const style = document.createElement("style");
style.textContent = `@layer properties, theme, base, kit, components, utilities;${css}${tourCss}`;
document.head.append(style);
applyTheme();
trackInput();
keepLinksInFrame();
// Start each run on the sample group study rooms, including after replay.
navigate({ page: "find", params: { type: demoFilters().facilityTypes[0]!.id } }, true);

const root = document.getElementById("root")!;
const client = new QueryClient({ defaultOptions: { queries: { staleTime: 30_000, refetchOnWindowFocus: false, retry: false } } });
createRoot(root).render(
  <StrictMode>
    <QueryClientProvider client={client}>
      <KitProvider>
        <DemoBoard />
      </KitProvider>
    </QueryClientProvider>
  </StrictMode>,
);
