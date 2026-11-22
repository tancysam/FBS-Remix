import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { defineConfig, type Plugin } from "vite";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(here, "..");

/**
 * Writes the files next to content.js that are not copied as they are from `public/`:
 * - `manifest.json`, from `extension/manifest.json` with the version from `package.json`, so the
 *   version is written in one place only;
 * - `licenses/`, the licence of the font that is bundled into the board (board/main.js), which the OFL asks to travel with it.
 */
function extensionFiles(): Plugin {
  const manifest = path.join(here, "manifest.json");
  const pkg = path.join(root, "package.json");
  const fontLicence = path.join(root, "web", "src", "fonts", "OFL.txt");
  return {
    name: "fbs-remix-extension-files",
    buildStart() {
      for (const file of [manifest, pkg, fontLicence]) this.addWatchFile(file);
    },
    generateBundle() {
      const { version } = JSON.parse(readFileSync(pkg, "utf8")) as { version: string };
      const { manifest_version, name, ...rest } = JSON.parse(readFileSync(manifest, "utf8")) as Record<string, unknown>;
      this.emitFile({
        type: "asset",
        fileName: "manifest.json",
        source: `${JSON.stringify({ manifest_version, name, version, ...rest }, null, 2)}\n`,
      });
      this.emitFile({ type: "asset", fileName: "licenses/AlloVariable-OFL.txt", source: readFileSync(fontLicence) });
    },
  };
}

/**
 * Bundles content.ts, the small loader that Chrome runs in the FBSM page and in the board's frame, into one
 * classic script next to the manifest. The board itself is built by vite.board.config.ts into dist/board/;
 * build.mjs runs both. This build copies public/ and must not empty dist/, which holds the board.
 */
export default defineConfig({
  root: path.join(root, "web"),
  publicDir: path.join(here, "public"),
  plugins: [extensionFiles()],
  define: { "process.env.NODE_ENV": JSON.stringify("production") },
  build: {
    outDir: path.join(here, "dist"),
    emptyOutDir: false,
    target: "chrome120",
    lib: {
      entry: path.join(here, "content.ts"),
      formats: ["iife"],
      name: "FbsRemix",
      fileName: () => "content.js",
    },
  },
});
