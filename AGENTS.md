# Working in this repo

FBS Remix is a Chrome extension that shows an availability board over SMU's FBS site. It runs only on `https://fbsm.intranet.smu.edu.sg/FBSMobile_UI/*`.

## Ground rules

- No new permissions, hosts, telemetry or background service worker without asking.
- The board runs in an iframe over the FBSM page. In `web/`, `window` and `document` are the frame's; the FBSM page is `window.parent`.
- Never unmount or remove FBSM's DOM. It is only hidden with CSS; removing it breaks its router.
- Do not change request shapes without evidence from the site's own scripts (the `docs/fbsm/` reference lives in the private development repository, not this branch).
- Requests go one at a time with a 400 ms pause (`src/config.ts`); keep both. `client.withSession` runs the most urgent waiting operation first (`user`, `visible`, `normal`, `bulk`, `idle`); give anything new the level that matches how soon the person needs it.
- Keep the docs in step: `README.md` for people using the extension, `PRIVACY.md` for anything sent or kept, a `CHANGELOG.md` line for every change people would notice.

## Layout

- `extension/` - the Manifest V3 extension.
  - `manifest.json` - only the `storage` permission (the popup's "Open automatically" setting, `autoOpen` in `chrome.storage.local`, read by `content.ts`) and no version (the build writes `package.json`'s). Its one `web_accessible_resources` entry, limited to the FBS site, lets the frame `import()` `board/*`; it cannot use `use_dynamic_url`, which Chrome refuses for `import()`.
  - `content.ts` - the entry, run by both frames, so it stays small: nothing from React or the board. In the top frame it hides FBSM, adds the board iframe, and keeps the tab's icon, and its name ("FBS Remix") while the board shows. In the frame it imports `board/main.js`. It never assumes the page has a `<head>` yet.
  - `public/` - shipped as is: the toolbar popup (Open FBS Remix, the Open automatically setting, and SMU's FBS mobile and desktop sites), `demo.html` and the icons. `assets/icon/` holds the icon sources and `make-icons.mjs`.
  - `build.mjs`, `vite.config.ts` (content script, manifest, licences), `vite.board.config.ts` (the board as ES modules in `dist/board/`), `vite.demo.config.ts` (the demo page's script in `dist/demo/`: the whole board from `web/src/demo/`, with FBS's service and client swapped for sample data at build time, so it can never reach SMU), `licences.ts` (each bundle's `THIRD-PARTY-LICENSES.txt`, from the packages actually in it). The frame's address is `about:srcdoc`, so nothing may be fetched by a path: assets are inlined, and all CSS is imported `?inline` and added by `web/src/main.tsx`. A plain `.css` import or CSS module would be written to a file nobody loads.
- `src/` - the FBS integration (TypeScript, ESM, NodeNext). It speaks the OutSystems protocol of the real site. `service.ts` adds caching and the dry-run rule; `cache.ts` has the caches.
- `web/src/` - the board (React 19, Vite, Tailwind 4, TanStack Query).
  - `lib/api.ts` - the only way to reach FBS: use `api.*` and `keys.*`, never `fetch`.
  - `lib/host.ts` (link to the FBSM page), `lib/route.ts` (hash routing; page state that should survive a reload goes in the URL via `useParams`), `lib/store.ts` (localStorage values), `lib/time.ts` (slots and Singapore dates), `lib/input.ts` (keyboard or pointer, `data-input`), `lib/limits.ts` (the fixed table of daily allowances per room type, which FBS never sends), `lib/account.ts` (what FBS does differently for staff: no e-credit or daily limit check, fees in dollars; use `isStaff`, `shortOfCredits`, `feeText` and `feesText` rather than comparing `userType` or writing a fee's unit in a feature; a part that only needs to know the account reads it with `useAccount`, which never asks FBS, and leaves `useSession` to `App` and the booking panels), `lib/layout.ts` (where the booking panel goes: docked beside the board, a drawer over it, or a phone sheet; both panels use `features/booking/PanelShell.tsx`).
  - `lib/richText.ts` - FBS's notice HTML is parsed in an inert document and kept as text, paragraphs, lists, emphasis and web or mail links; `features/announcements/RichText.tsx` draws it with React. Never put FBS's HTML into the page any other way.
  - `ui/kit.tsx`, `ui/kit.css` - the controls (Button, Select, Dialog, Popover, `useToast`...), built on Chakra UI's unstyled parts. Use them instead of one-off controls; feature code never imports `@chakra-ui/react`. Floating parts inside a `Dialog` are portalled into it, so nothing on a dialog may keep a `transform` after its entrance.
  - `ui/Loading.tsx` - the wait screen, for an area with nothing to show yet.
  - `demo/` - the extension's demo page (`main.tsx`) and the sample service, client and host swapped in for it. Only `extension/vite.demo.config.ts` builds it; the board never imports it. Keep the sample service's methods in step with `src/service.ts`.
  - `features/` - `board` (board, finder, Quick book), `booking` (the booking panel), `bookings` (My bookings), `requests`, `announcements` (SMU's notices), `limits` (the account chip), `map`, `tour`, plus the command palette and sign-in.
  - `features/map/` - the Map page. Floors are traced into `plans/<building>-<level>.ts` (geometry only) and listed in `floors.ts`; see `tools/floor-check.ts` to add one. three.js and `FloorScene` load through an `import()` in `Plan.tsx`; anything else that needs three.js must do the same, or it lands back in `main.js`.
  - `index.css` - design tokens. Use token classes (`bg-surface`, `text-ink-2`, `border-line`, `bg-brand`...), never raw colours. Corners: `rounded-inner`, `rounded-control`, `rounded-panel`, `rounded-surface`, never `rounded-lg`/`xl`/`2xl`; something rounded inside another is one step tighter.
- `test/` - `node:test` suites run with `tsx`; `test/fake-site.ts` stands in for FBS.
- `scripts/package.mjs` - the release zip and its list of shipped files.
- `docs/development.md` - building, releasing and FBS integration notes.

## Commands

- `npm run build` - bundle into `extension/dist`. `npm run dev` rebuilds on change; reload the extension in `chrome://extensions` afterwards.
- `npm run typecheck`, `npm test`.
- `npm run package` - build, check the shipped files and zip `release/fbs-remix-<version>.zip`. A `v<version>` tag does the same in CI and publishes a GitHub release.

## UX rules

- A write to FBS always has a review step showing exactly what will happen, then an explicit confirm.
- A new booking's review shows SMU's acknowledgement and declaration word for word (`features/booking/Terms.tsx`), unticked every time, and confirm stays off until it is accepted.
- Say what is happening: loading, saved, failed. Errors use plain words and offer the next step.
- Never rely on colour alone. Everything works with the keyboard and has an accessible name.
- Wording: sentence case, no jargon, no exclamation marks.

## Motion and touch

Reuse the curves, durations and classes in `index.css` and `kit.css` (`--ease-out`, `--ease-drawer`, `rise`, `sheet`) instead of writing new ones. The motion skills in `.agents/skills/` (git-ignored) are the reference when installed.

- Animate `transform`, `scale` and `opacity` only. With reduced motion, fade in place.
- Nothing eases in after a key press: entrances are dropped while `data-input` is `keys`.
- Use Tailwind's `hover:`, and give every control its own `active:` state.
- Fields are 16px on touch screens. Never turn zoom off.
- Only the map moves with the pointer, slightly, and never for touch or reduced motion.
- A drag sets state only when its value changes, and ends when the button is let go outside the window.
- Choosing time by touch never takes scrolling away: a swipe scrolls, a tap selects, a 350 ms hold (`lib/hold.ts`) starts a drag, and the ends of a choice have knobs. Only a mouse drags straight away.
