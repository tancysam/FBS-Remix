// Builds the extension into extension/dist: the board (vite.board.config.ts) into dist/board/, then the
// loader and the copied files (vite.config.ts). `--watch` rebuilds either when its files change.
import { rmSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { build } from "vite";

const here = path.dirname(fileURLToPath(import.meta.url));
const watch = process.argv.includes("--watch");

// Each build empties only its own part, so old files are cleared here first.
rmSync(path.join(here, "dist"), { recursive: true, force: true });

for (const config of ["vite.board.config.ts", "vite.config.ts"]) {
  await build({ configFile: path.join(here, config), build: watch ? { watch: {} } : {} });
}
