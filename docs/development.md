# Development

Needs Node 20 or newer.

```sh
npm install
npm run build      # bundle the extension into extension/dist
npm run dev        # rebuild on change
npm run typecheck  # tsc --noEmit for the integration and the web app
npm test           # node:test suites
npm run package    # build, check what ships, and zip it into release/
```

Load `extension/dist` with Load unpacked in `chrome://extensions` (Developer
mode on). After a build, or after `npm run dev` rebuilds, click reload on the
FBS Remix card, then reload the FBS tab. Content scripts are not hot-reloaded.

The tests run against a fake FBS site in `test/fake-site.ts`.

## Repository layout

- `extension/` - the Manifest V3 extension: `manifest.json` (without a
  version), the toolbar popup and icons in `public/`, the icon sources in
  `assets/icon/`, `content.ts` (a small loader that both frames run) and the
  build (`build.mjs`, `vite.board.config.ts`, `vite.demo.config.ts`,
  `vite.config.ts`).
- `src/` - the FBS integration, which speaks the OutSystems protocol of the
  real site.
- `web/` - the board itself (React 19, Vite, Tailwind 4, TanStack Query,
  Chakra UI's unstyled parts).
- `test/` - `node:test` suites run with `tsx`.
- `scripts/package.mjs` - the release zip.

## What ships

`npm run build` runs `extension/build.mjs`, which empties `extension/dist/` and
runs three builds: `vite.board.config.ts` for `dist/board/`,
`vite.demo.config.ts` for `dist/demo/`, then `vite.config.ts` for the loader
and the copied files. It writes:

- `content.js` - the small loader that Chrome runs in the FBSM page and in the
  board's frame (from `extension/content.ts`);
- `board/main.js`, `board/shared.js` - the board, its styles and its font, as
  ES modules that only the board's frame imports (from `web/src/main.tsx`);
- `board/FloorScene.js` - the 3D map and three.js, loaded the first time the
  Map page opens;
- `demo.html` (from `extension/public/`), `demo/demo.js` and
  `demo/FloorScene.js` - the demo page, a second build of the whole board on
  sample data (from `web/src/demo/main.tsx`). It is an extension page of its
  own, not web accessible;
- `manifest.json` - `extension/manifest.json` with the version from
  `package.json`;
- `popup.html`, `popup.js` and `icons/icon-{16,32,48,128}.png` - copied from
  `extension/public/`;
- `licenses/AlloVariable-OFL.txt` - the licence of the bundled font;
- `board/THIRD-PARTY-LICENSES.txt`, `demo/THIRD-PARTY-LICENSES.txt` - the
  licence of every npm package with code in that bundle, read from the bundle
  itself by `extension/licences.ts`, plus Tailwind, which writes the CSS. The
  build fails if a bundled package has no licence file.

`scripts/package.mjs` refuses to zip a build with any other file in it, so a
new file has to be added to its list on purpose. Keep anything that does not
ship out of `extension/public/`.

The icons are drawn in `extension/assets/icon/make-icons.mjs`. Edit the grids
there and run `node extension/assets/icon/make-icons.mjs`: it writes the PNGs
into `extension/public/icons/` and the SVG and a preview sheet next to itself.

## Releasing

1. Run `npm version <version> --no-git-tag-version`, which sets the version
   in `package.json` and `package-lock.json`. The manifest takes it from there.
2. Rename the changelog's top section to `## <version> - <date>` and fill it
   in.
3. Commit, then tag and push: `git tag v<version>` and
   `git push origin v<version>`.

The release workflow then typechecks, tests, builds, checks that the tag
matches `package.json`, zips the build and publishes a GitHub release with that
changelog section as its notes. To try it locally, run `npm run package`.

## Adding a floor to the map

Each floor is one file in `web/src/features/map/plans/`, traced from SMU's
2011 floor directory (the library from its 2022 plans). Add each new plan to `PLANS` in
`web/src/features/map/floors.ts`. No two spaces may overlap, and a test checks that every
room on every floor fits its label.

## FBS integration notes

- Each FBSM endpoint needs a version hash that changes when SMU redeploys. The
  extension ships the hashes for module version `Lv9fcYdKqEVuoaj9K9DIyg` and,
  when FBS reports a mismatch, re-reads the current hashes from the live
  scripts and caches them in `localStorage` under `fbs.apiVersions`. A read is
  retried once; writes are never re-sent. If the message persists after a
  reload, the endpoint path itself changed and the extension needs updating.
- The facility search caps at 50 rooms per call. Broader searches are split by
  building, level and facility type and merged, and a search that still cannot
  be split reports truncation instead of silently returning partial results.
- FBSM's search page puts one building and one facility type in each request,
  though `ActionSearchCS` takes lists. When several are chosen
  (`type=T1,T2` in the URL), the board sends one search per building and type
  pair, exactly as FBSM would, and joins the rooms (`src/ids.ts`,
  `service.rooms`). Each pair's room list is kept on its own, so adding a type
  only searches the new one.
- What the server does with more than one ID in a list, tested live on
  2026-11-23 (module version `Lv9fcYdKqEVuoaj9K9DIyg`, read-only searches):
  - `Buildings`: only the last ID is used. School of Accountancy gave 18
    Group Study Rooms and SCIS 1 gave 13; both in one list gave SCIS 1's 13.
  - `FacilityTypes`: rooms of any of the types. In School of Accountancy,
    Group Study Room (18) and Classroom (1) in one list gave exactly those 19
    of the building's 34 rooms.
  - `Levels` and `Equipment` were not tested.
  FBSM itself never sends more than one, so neither behaviour is promised.
- Requests to FBS go one at a time, at least 0.4 s apart, most urgent first.
- The availability table is parsed with the same cell rules as the site's own
  script; FBS's error messages are passed back as-is.
- A schedule read covers at most 10 rooms. Before a booking write, the chosen
  slots are checked against a fresh schedule.
- The daily allowances are not sent by FBS. They were found with FBS's
  read-only credit check and a real booking, and are kept in
  `web/src/lib/limits.ts`. A room's type is read from its name.
- The reference for FBS's request shapes, and the scripts that regenerate it
  after a redeploy, are kept in the private development repository, not here.

## When to consider the header-rewrite rule

The manifest has no header rules. From a desktop Chrome user agent with no
Referer, the FBSM page, `moduleservices/moduleinfo`, the screen scripts and an
anonymous `screenservices` POST all pass the web firewall. A
`declarativeNetRequest` rule that sets User-Agent and Referer was considered
and left out.

Add it only if FBSM turns out not to load, or not to stay signed in, in plain
desktop Chrome. It would add permissions to the manifest, so test the plain
case first.
