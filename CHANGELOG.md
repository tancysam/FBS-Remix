# Changelog

Each release's notes are taken from its section here, so keep the heading as
`## <version>`.

## 0.2.1 - 2026-11-24

- The booking form remembers your recent purposes and co-bookers again after
  a reload. They are kept on this browser for your account only, so someone
  else signing in on it does not see them.
- Co-booker search finds the words you type in any order: "alex tan" now also
  finds "TAN DEE ALEX", which FBS on its own leaves out, and so does
  "tan, alex", written the way FBS shows names. It shows how many were
  found and the first 4, with Show all to scroll through the rest. People you
  booked with recently come first, then people whose name has every word you
  typed, then people matched partly through their email.

- Daily limits no longer count bookings someone else made and added you to as
  a co-booker. Only bookings you make use your hours.
- On those bookings, Edit and Cancel in My bookings are switched off, as FBS
  does not allow them either. Hover, focus or tap them to see who can.
- Every booking in My bookings has a people chip below the room name: it
  shows who made the booking, you or the person who added you. Hover, click or
  tap it to open a list of everyone on it. Mouse-opened panels close when you
  leave the chip and panel, even if the chip still has focus. Switching between
  chips no longer dismisses the popover you are hovering over.
  Your upcoming bookings include their co-bookers. FBS leaves co-bookers out of
  its list, so each booking is looked up on its own, one at a time. Failed
  co-booker lookups show an error and a Retry button. Co-bookers are listed by
  name only, without the email address FBS adds after it.
- When no single room is free long enough but rooms back to back are, the
  board lists them as numbered steps with their times instead of one long
  sentence. Dates such as "Tue 1 Dec" keep their capitals mid-sentence.
- Room names are no longer cut short when the booking panel makes the board
  narrow on a wide window. The room goes on the first line and the building
  under it, as on a phone, and the earliest-time label is left out until there
  is room for it.
- On a half-screen window or a tablet, the booking panel opens over the right
  of the board instead of rising from the bottom and covering it. The board
  keeps its width, and the time you chose is scrolled to stay in sight, even
  late in the day or on Whole day. The filters above the board and the status
  line below it stay uncovered. On
  wide windows it stays beside the board, and phones keep the bottom sheet.

## 0.2.0 - 2026-11-23

- Facility type and Building now take more than one choice: tick as many as you
  like and the board shows the rooms for all of them. Level can be picked when
  one building is chosen.
- The extension is now named FBS Remix (Beta) in Chrome.

## 0.1.1 - 2026-11-23

- The toolbar menu has a new layout: Open FBS Remix at the top, then an Open
  automatically setting and buttons for SMU's FBS mobile and desktop sites.
- Open automatically, on by default: turn it off and FBS opens as SMU made it
  until you choose Open FBS Remix. The extension now asks Chrome for storage to
  remember this.
- While SMU's original site is showing and the board has not been opened in
  that tab, the board is not loaded and sends nothing to FBS.

## 0.1.0 - 2026-11-22

The first release.

- An availability board over the FBSM page: every half-hour slot for a day and
  a set of rooms, with a week view for one room.
- Find me a room on wider screens, and Quick book with a compact board on
  phones.
- Booking, with a review step before anything is sent. The review shows SMU's
  terms of use and declaration word for word, and confirm stays off until you
  accept them.
- My bookings: search, cancel and edit, each with a review step.
- Requests: confirm or reject co-booking requests, with a comment. Each request
  shows the room, building and floor, the day and time, and who asked.
- E-credit amounts are shown to two decimal places.
- A Map page with fourteen floors of SCIS1, SOE/SCIS2, LKCSB, SOA and Li Ka
  Shing Library.
- An account chip with e-credits and each room type's daily allowance.
- Open the practice demo in a new tab from the account panel.
- SMU's notices from FBS behind a megaphone in the header, with a dot while any
  are unread and a short message when a new one appears.
- A command palette (Ctrl+K or Cmd+K) and keyboard shortcuts (`?`).
- Light and dark themes.
- A short welcome note the first time the board opens, with links to the
  website (which has a demo) and the GitHub repository.
- The tab shows the FBS Remix icon, and its name while the board is open.
- On touch screens, choosing time without losing scrolling: tap a slot, then tap
  a later one to make it longer, hold a slot and drag, or drag the knobs at
  either end.
