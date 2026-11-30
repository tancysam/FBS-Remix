# FBS Remix

[![Chrome Web Store](https://img.shields.io/badge/Chrome_Web_Store-Install_FBS_Remix-4285F4?logo=googlechrome&logoColor=white)](https://chromewebstore.google.com/detail/fbs-remix/hlpbclenofbjchepandffncmpioehobo)

A Chrome extension for booking SMU facilities through FBS Mobile
(`fbsm.intranet.smu.edu.sg`), using your own signed-in browser session.

> [!IMPORTANT]
> Hi! This extension was created to improve the experience of SMU students using
> the Facility Booking System (FBS). While FBS already does its job of allowing
> students to book rooms on campus with a very reliable system, I felt that I could 
> try my hand at improving the user experience.
>
> Also, I'm currently procrastinating and avoiding studying for finals, so...
> yeah, this seemed like a lot more fun!
>
> If you encounter any issues or have suggestions for improvements, feel free to
> open an issue on GitHub or contact me directly. I develop at my own pace, so do
> know there is no warranty for this extension!
>
> Enjoy, and happy booking!

On the official FBS site, finding an open room means clicking through search
results and opening each room's calendar one by one. FBS Remix puts everything
on one availability board right on the FBS page. Pick a date and the rooms you
want, see every half-hour slot at once (free, booked, pending, or closed), and
book from the same screen.

You also get:

- Week view to check one room across several days
- Pick several facility types and buildings at once
- "Find me a room" on desktop and "Quick book" on phones
- A review screen with SMU's terms before anything is sent
- A floor map showing where each room is
- A daily allowance meter in the header, broken down by room type
- One place to view, edit, or cancel your bookings, and confirm or reject
  co-booking requests
- SMU notices under the megaphone icon in the header
- Shareable links that save your date and filters in the URL
- Full keyboard support and a quick menu (Ctrl+K or Cmd+K)
- An option to switch back to the original FBS site anytime, or to stop the
  board opening by itself

It has no tracking, asks Chrome only for storage (to remember one setting), and
only runs on the SMU FBS site.

**[Get FBS Remix on the Chrome Web Store][store]**

> [!NOTE]
> This extension simply replaces the front end of the mobile version of SMU's
> Facility Booking System (FBS). It does not collect, transmit or store any of
> your personal data for analytics, telemetry or monitoring purposes. The desktop
> version of FBS remains unaffected by this extension, so you can continue using that as per usual.
>
> All booking-related requests are made directly to SMU's existing systems. Your
> authentication and login session remain within your browser, and no data is
> sent to me or to any external servers operated by me.
>
> For full transparency, the extension is open source, and you are welcome to
> inspect the source code yourself. If you are uncomfortable using the version
> distributed through the Chrome Web Store, feel free to clone this repository,
> [build the extension](docs/development.md) and install it manually using
> Chrome's "Load unpacked" feature.

## Install

Works in Chrome 120 or newer.

### From the Chrome Web Store

1. Open [FBS Remix on the Chrome Web Store][store] and choose **Add to Chrome**.
2. Click the FBS Remix icon in the toolbar, or open
   https://fbsm.intranet.smu.edu.sg/FBSMobile_UI/ yourself, while signed in to
   SMU.

The board appears over the FBS page. Chrome keeps the extension up to date by
itself.

[store]: https://chromewebstore.google.com/detail/fbs-remix/hlpbclenofbjchepandffncmpioehobo

### From a release, by hand

1. Download `fbs-remix-<version>.zip` from the latest release and unzip it.
2. Open `chrome://extensions` and turn on Developer mode.
3. Choose **Load unpacked** and select the unzipped folder.
4. Open FBS as above.

To update, unzip the new release over the same folder, click reload on the FBS
Remix card in `chrome://extensions`, then reload the FBS tab.

To build it from the code instead, see [docs/development.md](docs/development.md).

## Using it

### Board

Pick a date and the rooms you care about. The board shows every half-hour slot
for the day at once, with free, booked, pending approval, unavailable and your
own bookings marked. Select a run of free slots to start a booking. A week view
shows one room across several days. The date and filters are kept in the
address, so a reload or a shared link opens the same board.

### Find me a room

On a computer or tablet, choose **Find me a room** on the board. It uses the
board's date and room filters. Set how long you need and when, then press
**Find rooms**. If a matching room is free only
outside your time window later that day, the finder shows its exact time. A
suggestion opens the booking panel, where you enter the details and review the
booking.

On a phone, the header switches between Quick book and a compact board, and
your choice is remembered. Quick book asks when, how long and where, then
shows rooms when you press **Find rooms**.

### Map

The Map page shows one floor from straight above, to find where a room is.
Fourteen floors are drawn: SCIS1 (2, 3), SOE/SCIS2 (2 to 5), LKCSB (2, 3),
SOA (2, 3) and Li Ka Shing Library (2 to 5). Every bookable room is labelled
with its letters and number (GSR 3-2, SR 3-1). Pinch, double tap, use the zoom
buttons or Ctrl and the scroll wheel to zoom in, then drag to move around.

Choose a room to see its details and its week ahead beside the plan. Free time
chosen there opens on the board with the booking panel ready. If your browser
cannot show the 3D plan, a flat one shows instead. The room dialog on the board
also shows the plan under "Where it is".

### Booking

Select free time on the board, or pick a suggestion from the finder, and the
booking panel opens. Fill in the details, then review the booking before it is
sent. As on FBS itself, you need to accept SMU's terms of use and declaration,
shown word for word, before you can confirm.

When a room needs co-bookers, search for them by name or email; the words can
be in any order, with or without commas. People you booked with recently are listed first, then people
whose name has every word you typed, then people matched partly through their
email. The first 4 show, and Show all lists everyone found.

### Notices from SMU

SMU's announcements on FBS (a frozen booking period, a closure) are behind the
megaphone in the header, which shows a dot while any are unread. A new notice
also shows a short message the first time it appears.

### My bookings

Upcoming, past and cancelled bookings, with search. Cancel or edit a booking
from here. Each change shows a review step before anything is sent. Each card's
people chip sits below the room name. Hover, click or tap it to see who made the booking and,
for your upcoming ones, its co-bookers. A booking someone else made and added you to as a co-booker is
listed too, but its Edit and Cancel are switched off: only they can change it.
If co-bookers cannot be loaded, the people popover explains this and offers Retry.

### Requests

Co-booking requests waiting for you. Confirm or reject one, with a comment.

### Account and daily allowance

The account chip in the header shows who is signed in and a meter for today's
most used room type. Its panel shows your account and e-credits, a bar for each
room type booked on the chosen day, the types you have not touched with their
whole allowance, and the app's settings: theme, keyboard shortcuts and the
original site. Choose **Demo** in this panel to open the practice board in a
new tab. The version of FBS Remix you have is shown at the foot of the panel.

Each room type has its own daily allowance, and bookings add up across every
room of that type. Only bookings you make count: one you were added to as a
co-booker uses the allowance of whoever booked it. FBS does not send these limits, so the extension keeps a
fixed table, found in November 2026:

| Room type | Per day |
| --- | --- |
| Group study rooms, classrooms, seminar rooms | 4 h |
| Project rooms (and, separately, Li Ka Shing level 5 project rooms) | 3 h |
| Chatterboxes, phone booths, study booths, SMUC rooms | 2 h |
| Meeting pods | 2 h, one booking |

Staff accounts are not held to e-credits, as on FBS itself: FBS skips its
credit and limit check for staff and shows a booking's cost as a fee in
dollars. So the account panel shows staff no e-credits or allowances, costs
are shown in dollars, and a booking is never stopped for want of e-credits.

### Keyboard

Everything works with the keyboard. Ctrl+K (Cmd+K on a Mac) opens a command
palette to jump to a page, a day or a room. Press `?` for the full list of
shortcuts.

### Switching back to the original site

The account panel, or the header when you are signed out, has a "Show the
original FBS site" button. It hides the board and reveals the FBSM page
underneath. A small "Open FBS Remix" button at the bottom right of the original
page brings the board back. The board also comes back on every page load,
unless Open automatically is off in the toolbar menu.

The toolbar menu has the same choices:

- **Open FBS Remix** opens the board in a new tab.
- **Open automatically**, on by default. Turn it off and FBS opens as SMU made
  it; choose **Open FBS Remix** in the menu, or the button at the bottom right
  of the page, when you want the board. A link copied from the board still
  opens it the first time.
- **FBS mobile site** shows SMU's original mobile site, in the current tab if
  it is already on FBS.
- **FBS desktop site** opens https://fbs.intranet.smu.edu.sg/home in a new
  tab. The extension does not run there.

## Safety and privacy

Nothing is sent to FBS until you have seen a review of exactly what will
happen and confirmed it, and a confirmed change is never retried on its own.
The extension asks Chrome only for `storage`, to remember the Open
automatically setting, has no telemetry and talks to no host other than
`fbsm.intranet.smu.edu.sg`. [PRIVACY.md](PRIVACY.md) has the
details: what is stored, where, and for how long.

## How it works

A content script runs on
`https://fbsm.intranet.smu.edu.sg/FBSMobile_UI/*`. In the top frame it hides
the FBSM app with CSS and adds a full-page same-origin iframe. The FBSM app is
only hidden, never removed, because removing it breaks its router. The same
small script runs in the iframe, where it loads the board from the extension's
own files, so the FBSM page itself never loads the board. The 3D map's code is
loaded only when the Map page first opens. Because the frame is same-origin
with FBSM, requests need no CORS and the browser sends its own cookies.

There is no sign-in flow of its own. Sign in to FBS as usual in Chrome. While
the board is open and idle, it sends one read-only request to FBS every 20
minutes so the session does not time out.

## Troubleshooting

### The board does not appear

- Click the FBS Remix icon in the toolbar and check that Open automatically is
  ticked, or choose Open FBS Remix there.
- Check the extension is enabled in `chrome://extensions`. If you installed it
  by hand, Developer mode must stay on.
- Check the tab URL starts with
  `https://fbsm.intranet.smu.edu.sg/FBSMobile_UI/`.
- After installing or updating, reload the extension and then the tab.
- Errors show on the extension card in `chrome://extensions` and in the page
  console.

### The board says you are not signed in

- Choose "Show the original FBS site" and sign in there, including the
  two-step prompt.
- Choose "I have signed in" to refresh the FBS page and check your session again.
- If the board does not come back after FBS reloads, choose "Open FBS Remix"
  at the bottom right of the original page. It stays away on reload when Open
  automatically is off in the toolbar menu.
- Check you are on the SMU network or VPN.

### "FBS screen changed"

SMU has redeployed FBS. The extension reads the new endpoint versions from the
live site by itself, so reload the page first. If the message stays, the
extension needs an update.

## Changes

See [CHANGELOG.md](CHANGELOG.md).
