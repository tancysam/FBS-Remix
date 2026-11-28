import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig, type Plugin } from "vite";
import { thirdPartyLicences } from "./licences.ts";

const here = path.dirname(fileURLToPath(import.meta.url));
/** package.json's version, shown at the foot of the account panel. */
const { version } = JSON.parse(readFileSync(path.join(here, "..", "package.json"), "utf8")) as { version: string };
const web = path.join(here, "..", "web");
const demo = path.join(web, "src", "demo");

/**
 * Swaps three modules for the demo's own, by the file they would resolve to:
 * - `src/service.ts` for `sample-service.ts`, made-up rooms that keep pretend bookings in memory;
 * - `src/client.ts` for `client.ts`, a client with no way to send, so this build holds no code that reaches SMU;
 * - `web/src/lib/host.ts` for `host.ts`, since the demo page has no FBSM page underneath.
 */
function sampleData(): Plugin {
  const swaps: [RegExp, string, string][] = [
    [/\/service\.js$/, path.join("src", "service.ts"), path.join(demo, "sample-service.ts")],
    [/\/client\.js$/, path.join("src", "client.ts"), path.join(demo, "client.ts")],
    [/\/host$/, path.join("src", "lib", "host.ts"), path.join(demo, "host.ts")],
  ];
  return {
    name: "fbs-remix-demo-sample-data",
    enforce: "pre",
    async resolveId(source, importer, options) {
      const swap = swaps.find(([pattern, , stand]) => pattern.test(source) && importer !== stand);
      if (!swap) return null;
      const hit = await this.resolve(source, importer, { ...options, skipSelf: true });
      return hit && hit.id.endsWith(swap[1]) ? swap[2] : null;
    },
  };
}

/**
 * Builds the demo page that ships with the extension: `public/demo.html` loads `dist/demo/demo.js`. It is the whole
 * board, map included, from `web/src/demo/main.tsx`, on sample data swapped in at build time. It is an extension page
 * of its own (chrome-extension://…/demo.html), opened from the popup or the welcome dialog. It repeats the board's code rather than sharing dist/board/, since the swap is per build.
 */
export default defineConfig({
  root: web,
  publicDir: false,
  plugins: [react(), tailwindcss(), sampleData(), thirdPartyLicences(["tailwindcss"])],
  define: { "process.env.NODE_ENV": JSON.stringify("production"), __FBS_REMIX_VERSION__: JSON.stringify(version) },
  build: {
    outDir: path.join(here, "dist", "demo"),
    emptyOutDir: true,
    target: "chrome120",
    // Inlined like the board's, so the page needs nothing but its own scripts.
    assetsInlineLimit: () => true,
    modulePreload: false,
    cssCodeSplit: false,
    // demo.js holds the whole first screen, as board/main.js and board/shared.js do together (about 1.2 MB).
    chunkSizeWarningLimit: 1300,
    rolldownOptions: {
      input: path.join(demo, "main.tsx"),
      output: {
        format: "es",
        entryFileNames: "demo.js",
        chunkFileNames: (chunk) => (chunk.isDynamicEntry ? "[name].js" : "shared.js"),
      },
    },
  },
});
