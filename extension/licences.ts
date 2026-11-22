import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import type { Plugin } from "vite";

const nodeModules = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "node_modules");
const MARK = "/node_modules/";

/** The folder of the npm package a bundled module came from, or undefined for the project's own code. */
function packageDir(id: string): string | undefined {
  const file = id.replace(/^\0/, "").split("?")[0]!.replaceAll("\\", "/");
  const at = file.lastIndexOf(MARK);
  if (at < 0) return undefined;
  const parts = file.slice(at + MARK.length).split("/");
  const name = parts[0]!.startsWith("@") ? `${parts[0]}/${parts[1]}` : parts[0]!;
  return file.slice(0, at + MARK.length) + name;
}

function notice(dir: string): { name: string; text: string } {
  const pkg = JSON.parse(readFileSync(path.join(dir, "package.json"), "utf8")) as {
    name: string;
    version: string;
    license?: string;
  };
  const files = readdirSync(dir);
  const licence = files.find((f) => /^(licen[cs]e|copying)([.-]|$)/i.test(f));
  if (!licence) throw new Error(`${pkg.name} has no licence file to ship; add its notice to extension/licences.ts by hand.`);
  // Apache-2.0 also asks for a package's NOTICE file, when it has one.
  const notices = [licence, ...files.filter((f) => /^notice([.-]|$)/i.test(f))];
  const body = notices.map((f) => readFileSync(path.join(dir, f), "utf8").trim()).join("\n\n");
  const heading = `${pkg.name} ${pkg.version}${pkg.license ? ` (${pkg.license})` : ""}`;
  return { name: pkg.name, text: `${heading}\n${"-".repeat(heading.length)}\n\n${body}\n` };
}

/**
 * Writes THIRD-PARTY-LICENSES.txt next to a bundle: the licence of every npm package with code in it, which their
 * licences (MIT and the like) ask to travel with copies. The list comes from the bundle itself, so a new dependency
 * is covered without anyone remembering to add it. `extra` names packages whose output reaches the bundle without
 * being a module in it, such as Tailwind, which writes the CSS.
 */
export function thirdPartyLicences(extra: string[] = []): Plugin {
  return {
    name: "fbs-remix-third-party-licences",
    generateBundle(_options, bundle) {
      const dirs = new Set(extra.map((name) => path.join(nodeModules, name).replaceAll("\\", "/")));
      for (const out of Object.values(bundle)) {
        if (out.type !== "chunk") continue;
        for (const id of out.moduleIds) {
          const dir = packageDir(id);
          if (dir) dirs.add(dir);
        }
      }
      const notices = [...dirs].map(notice).sort((a, b) => a.name.localeCompare(b.name));
      this.emitFile({
        type: "asset",
        fileName: "THIRD-PARTY-LICENSES.txt",
        source:
          "FBS Remix includes the following open-source software in this folder's scripts. Their licences follow.\n\n" +
          notices.map((n) => n.text).join("\n\n"),
      });
    },
  };
}
