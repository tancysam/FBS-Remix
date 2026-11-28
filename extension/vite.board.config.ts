import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";
import { thirdPartyLicences } from "./licences.ts";

const here = path.dirname(fileURLToPath(import.meta.url));
/** package.json's version, shown at the foot of the account panel. */
const { version } = JSON.parse(readFileSync(path.join(here, "..", "package.json"), "utf8")) as { version: string };

/**
 * Builds the board as ES modules in dist/board/: `main.js`, which exports `mount`, and a file for each part
 * loaded later with `import()` (the 3D map and three.js). Only the board's frame loads them; content.ts
 * imports `main.js`, and the rest follow by relative address. The manifest lists `board/*` as web accessible.
 */
export default defineConfig({
  // Tailwind looks for class names under the root, so it is the web app, not this folder.
  root: path.join(here, "..", "web"),
  publicDir: false,
  plugins: [react(), tailwindcss(), thirdPartyLicences(["tailwindcss"])],
  define: { "process.env.NODE_ENV": JSON.stringify("production"), __FBS_REMIX_VERSION__: JSON.stringify(version) },
  build: {
    outDir: path.join(here, "dist", "board"),
    emptyOutDir: true,
    target: "chrome120",
    // The frame's base address is about:srcdoc, so nothing may be fetched by a path: every asset is inlined,
    // and Vite's preloading, which adds <link> tags to the document, is off. Imports between the modules
    // resolve against their own chrome-extension:// address, which works.
    assetsInlineLimit: () => true,
    modulePreload: false,
    cssCodeSplit: false,
    // Vite's 500 kB default is for files downloaded over a network; these load from disk. main.js holds the whole
    // first screen (React, CSS, the font) and FloorScene.js is three.js, loaded only on the Map page. 800 kB still
    // warns if something large lands in main.js again, like three.js or the full font.
    chunkSizeWarningLimit: 800,
    rolldownOptions: {
      input: path.join(here, "..", "web", "src", "main.tsx"),
      preserveEntrySignatures: "exports-only",
      output: {
        format: "es",
        entryFileNames: "main.js",
        // A part loaded with import() keeps its own name (FloorScene.js). Code it shares with main.js, which the
        // bundler splits out on its own, is named for what it is rather than for whichever module it starts with.
        chunkFileNames: (chunk) => (chunk.isDynamicEntry ? "[name].js" : "shared.js"),
      },
    },
  },
});
