# Privacy and safety

FBS Remix is an unofficial, student-made extension. It is not affiliated with
or endorsed by Singapore Management University.

FBS Remix runs only on `https://fbsm.intranet.smu.edu.sg/FBSMobile_UI/*`, in
your own signed-in browser session. It has no server of its own.

## What it sends, and where

- It sends requests only to `fbsm.intranet.smu.edu.sg`, the same endpoints the
  FBSM web app uses. The floor plans and the icons are inside the extension.
- There is no telemetry, analytics or crash reporting.
- It reads the page's own cookies only to get the CSRF token from the
  `nr2Users` cookie, which FBSM's own requests also send. Cookies are not sent
  anywhere else.
- While the board is open and idle, it sends one read-only request to FBS
  every 20 minutes so the session does not time out.

## What it keeps

> [!IMPORTANT]
> **Everything listed here stays in your own browser, on your own device.** None
> of it is sent to me, to any server of mine or to anyone else. FBS Remix has no
> server. It only uses these to remember your settings and to save you from
> waiting for FBS again.

The FBS sign-in token is kept only in the page's memory, and is gone when you
close or reload the tab.

The rest is kept in the browser's storage for the FBS site
(`fbsm.intranet.smu.edu.sg`), under names that start with `fbs.`:

| What | Name | Kept for |
| --- | --- | --- |
| Who was last signed in: your FBS username, user type and e-credit balance, so the board can tell when a different person signs in and clear their room lists | `fbs.session` | Until it changes |
| Room lists and filter lists, so the board opens without asking FBS again | `fbs.lists` | 24 hours, or until a different person signs in |
| Your settings: theme, favourite rooms, saved views, last search, whether to show the whole day, phone layout, last use type picked when booking | `fbs.theme`, `fbs.favourites`, `fbs.views`, `fbs.lastSearch`, `fbs.board.wholeDay`, `fbs.mobileView`, `fbs.lastUseType` | Until you change them |
| Whether you have closed the welcome note shown the first time the board opens | `fbs.welcomed` | Until you clear site data |
| Which of SMU's notices you have seen or read, as a short code made from each notice's text | `fbs.announcements` | While FBS still shows the notice |
| The current addresses of FBS's endpoints | `fbs.apiVersions` | Until FBS changes them |
| When the last request went out, so open FBS tabs keep to one request at a time | `fbs.lastRequestAt` | Overwritten by each request |
| For this tab only: the page you were on, an unfinished Quick book search, and a link you opened the board with | `fbs.places`, `fbs.quick.draft`, `fbs.quick.ran`, `fbs.link` | Until the tab is closed |

Names and details you type into a booking (purpose, co-bookers) are kept only in
memory while the tab is open, and are never saved.

The extension writes no files and keeps nothing outside the FBS site. Removing
the extension and clearing site data for `fbsm.intranet.smu.edu.sg` removes
everything it kept.

## Permissions

The manifest asks for no permissions. There is no background service worker,
no `host_permissions` and no `declarativeNetRequest`. Nothing runs unless an
FBS tab is open or the toolbar icon has just been clicked; the toolbar popup
only opens the FBS site in a new tab.

The manifest has one `web_accessible_resources` entry, for the FBS site only.
It lets the board's frame load the board's code from the extension's own files
(`board/*.js`). Those files are the extension's code and hold no data. It also
means FBS's pages could tell that the extension is installed, which they can
already see from the board covering the page.

## Changes to your bookings

- Every change is a dry run first. You see exactly what will happen: room,
  time, purpose, fee, co-bookers, and the before and after record for edits.
  Nothing is written until you confirm.
- Writes are never retried automatically. If FBS rejects a confirmed change, or
  the request format has gone stale, the board reports it and does not send the
  write again. If a confirmed change gets no clear answer, the board says it
  may or may not have gone through and asks you to check My bookings first.
- One limit sits below the extension. If a connection Chrome was reusing is
  reset before any reply arrives, Chrome itself sends the request again on a
  new connection. Page code cannot turn this off, and FBS's own site behaves
  the same way.
- Requests go one at a time, at least 0.4 s apart, across every open FBS tab.
