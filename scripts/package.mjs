// Zips extension/dist into release/fbs-remix-<version>.zip, after checking it holds exactly what should ship.
// Run through `npm run package`, which builds first. Pass a tag (`v1.2.3`) to check it matches the version.
import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync, readdirSync, rmSync, statSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const dist = path.join(root, "extension", "dist");

const fail = (message) => {
  console.error(`package: ${message}`);
  process.exit(1);
};

/** Every file the extension needs, and nothing else. A new file in the build has to be added here on purpose. */
const SHIPPED = [
  "board/FloorScene.js",
  "board/THIRD-PARTY-LICENSES.txt",
  "board/main.js",
  "board/shared.js",
  "content.js",
  "demo.html",
  "demo/FloorScene.js",
  "demo/THIRD-PARTY-LICENSES.txt",
  "demo/demo.js",
  "icons/icon-128.png",
  "icons/icon-16.png",
  "icons/icon-32.png",
  "icons/icon-48.png",
  "licenses/AlloVariable-OFL.txt",
  "manifest.json",
  "popup.html",
  "popup.js",
];

const files = (dir, prefix = "") =>
  readdirSync(dir).flatMap((name) => {
    const full = path.join(dir, name);
    const rel = prefix ? `${prefix}/${name}` : name;
    return statSync(full).isDirectory() ? files(full, rel) : [rel];
  });

let found;
try {
  found = files(dist).sort();
} catch {
  fail("extension/dist is missing. Run `npm run build` first.");
}
const missing = SHIPPED.filter((f) => !found.includes(f));
const extra = found.filter((f) => !SHIPPED.includes(f));
if (missing.length) fail(`extension/dist is missing ${missing.join(", ")}.`);
if (extra.length) fail(`extension/dist has files that should not ship: ${extra.join(", ")}.`);

const { version } = JSON.parse(readFileSync(path.join(root, "package.json"), "utf8"));
const manifest = JSON.parse(readFileSync(path.join(dist, "manifest.json"), "utf8"));
if (manifest.version !== version) fail(`manifest.json says ${manifest.version} but package.json says ${version}.`);

const tag = process.argv[2];
if (tag && tag !== `v${version}`) fail(`the tag is ${tag} but package.json says ${version}; expected v${version}.`);

const out = path.join(root, "release");
const zip = path.join(out, `fbs-remix-${version}.zip`);
mkdirSync(out, { recursive: true });
rmSync(zip, { force: true });
// -X leaves out file attributes that differ between machines; -D leaves out directory entries.
execFileSync("zip", ["-q", "-r", "-X", "-D", zip, ...SHIPPED], { cwd: dist, stdio: "inherit" });
console.log(`package: wrote ${path.relative(root, zip)} (${(statSync(zip).size / 1024).toFixed(0)} kB)`);
