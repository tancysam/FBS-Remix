# Changelog

Each release's notes are taken from its section here, so keep the heading as
`## <version>`.

## 0.2.4 - 2026-11-30

- Staff can book a room that has a fee. The board stopped any booking that
  cost more than your e-credits, but FBS does not hold staff to e-credits, so
  staff with none could not get past the booking panel.
- For staff, a booking's cost is shown as a fee in dollars, as on FBS, and the
  account panel no longer shows an e-credit balance.
- A room's week view no longer holds staff to a student's daily allowance when
  choosing a time.
- Editing a booking no longer warns of a fee when the fee is nothing.

## 0.2.3 - 2026-11-28

- The board no longer asks you to sign in while FBS still has you signed in.
- When editing a booking, Use type is picked from FBS's list.
- Edits and cancellations end with the same confirmation as a new booking.
- Dialogs in My bookings and Requests say what each button does and stay open
  while saving. If FBS does not say whether a change arrived, it is not offered
  again.
- The booking panel says when your time overlaps a booking you were added to as
  a co-booker.
- A room's week view chooses time the same way as the board, and a click picks
  the half hour under it straight away.
- The version is shown at the foot of the account panel.

## 0.2.2 - 2026-11-28

- Recent purposes and co-bookers are remembered again, for your account only.
- Co-booker search finds words in any order, with or without commas. People
  you booked with recently come first, and Show all lists everyone found.
- Co-bookers in My bookings are listed by name only.
- Rooms back to back are listed as numbered steps.
- Room names are no longer cut short on a narrow board.
- On half-screen windows and tablets, the booking panel opens over the board,
  leaving the filters uncovered and your chosen time in view.
- "I have signed in" now reloads the page.

## 0.2.1 - 2026-11-24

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
  co-booker lookups show an error and a Retry button.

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
