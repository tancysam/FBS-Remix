# Changelog

Each release's notes are taken from its section here, so keep the heading as
`## <version>`.

## Unreleased

- Editing a booking: Back to edit on the review now returns to your changes
  instead of closing the dialog, and Close leaves without saving.
- Accepting or declining a request: the dialog stays open while FBS saves your
  answer, the buttons say Accept request and Decline request, and a failed
  check offers Try again.
- Clearer wording when a room's free times can't be checked, when FBS saves an
  edit as a new booking, and on the "Booked by mistake?" cancel buttons.
- Escape or a click outside no longer closes the request dialog while FBS is
  saving your answer.
- When FBS does not say whether an answer, edit or cancel went through, the
  dialog no longer offers to send it again. It only offers Close, and the list
  behind it refreshes so you can see what happened.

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
