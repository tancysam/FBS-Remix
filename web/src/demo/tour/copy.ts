/**
 * Every word the first-use tour shows. The tour runs in a practice copy of the app with made-up rooms,
 * bookings and requests, so the person can try everything for real and nothing reaches FBS.
 * The engine (`Tour.tsx`, `steps.ts`) reads only this file for text. Keep the keys and the shape.
 *
 * Rules (AGENTS.md): sentence case, plain words, no jargon, no exclamation marks. Don't mention keyboard shortcuts.
 */

/** Steps on a laptop or wider screen (640 px and up), in order. */
export const DESKTOP_STEPS = ["welcome", "date", "filters", "drag", "booking", "terms", "room", "favourite", "finder", "map", "bookings", "requests", "notices", "account", "finish"] as const;
/** Steps on a phone (below 640 px), in order. */
export const PHONE_STEPS = ["m-welcome", "m-switch", "m-quick", "m-board", "m-booking", "m-terms", "m-favourite", "m-map", "m-bookings", "m-requests", "m-notices", "m-account", "m-finish"] as const;

export type TourStepId = (typeof DESKTOP_STEPS)[number] | (typeof PHONE_STEPS)[number];

export interface StepCopy {
  title: string;
  /** One or two short sentences. */
  body: string;
  /** For a step the person can try: the line inviting them to do it. */
  tryIt?: string;
  /** Shown in place of `tryIt` once they have done it. */
  done?: string;
}

export const TOUR_COPY: Record<TourStepId, StepCopy> = {
  welcome: {
    title: "Welcome to FBS Remix",
    body: "This is a practice copy with made-up rooms. Try booking anything; nothing gets sent to FBS. FBS Remix is unofficial and student-made, not an SMU service.",
  },
  date: {
    title: "Pick a day",
    body: "Jump to any day this week, or use the arrows to move a week ahead. The calendar button opens any date.",
  },
  filters: {
    title: "Filter the board",
    body: "Narrow by facility type and building (pick as many of each as you like), how long you need or time of day. Favourites shows starred rooms, and More adds capacity and equipment.",
  },
  drag: {
    title: "Pick a time",
    body: "Each row is a room, split into half-hour blocks. White blocks are free.",
    tryIt: "Drag across a few free blocks in the highlighted row.",
    done: "Your time is picked, and the booking panel has opened on the right. Press Next to fill it in.",
  },
  booking: {
    title: "Fill in the booking",
    body: "The panel starts with the time you picked. Change it here if you like, and the cost updates as you go. Nothing is sent yet.",
    tryIt: "Type a purpose, then click Review booking.",
    done: "This is the review: exactly what would be sent, before anything is. Press Next for the last part.",
  },
  terms: {
    title: "Accept SMU's terms, then confirm",
    body: "Every new booking shows SMU's terms of use and declaration word for word, unticked each time. Confirm booking stays off until you tick the box.",
    tryIt: "Tick the box, then click Confirm booking.",
    done: "Booked, in practice only. With the extension, this is the moment it goes to FBS.",
  },
  room: {
    title: "Check room details",
    body: "Click a room name to see its capacity, equipment and week ahead.",
  },
  favourite: {
    title: "Star the rooms you like",
    body: "Starred rooms stay at the top of the board, and the Favourites filter shows only them.",
    tryIt: "Click the star next to this room.",
    done: "Starred. Click it again any time to take it off.",
  },
  finder: {
    title: "Find me a room",
    body: "Tell it how long you need and when. If no single room is free that long, it lines up rooms back to back.",
  },
  map: {
    title: "See rooms on Map",
    body: "Every bookable room is drawn on its floor plan.",
    tryIt: "Click a room on the map to see its week ahead.",
    done: "That is its week ahead. Free time picked there opens on the board, ready to book.",
  },
  bookings: {
    title: "Manage My bookings",
    body: "All your bookings live here. Edit or cancel them, or add them to your calendar.",
  },
  requests: {
    title: "Answer co-booker requests",
    body: "When a friend books a room with you, their request lands here, with the room, the day and time, and who asked.",
    tryIt: "Click Accept or Decline on this one.",
    done: "Answered, in practice only. With the extension, your answer goes to FBS.",
  },
  notices: {
    title: "Notices from SMU",
    body: "When SMU posts a notice, such as a closure, the megaphone shows a dot. Click it to read them. These ones are made up.",
  },
  account: {
    title: "Limits and settings",
    body: "Check your daily allowance per room type and your e-credits. Switch theme or open the original FBS site here.",
  },
  finish: {
    title: "Now it is your turn",
    body: "Keep exploring the sample rooms. Your practice bookings disappear when you reload.",
  },

  "m-welcome": {
    title: "Welcome to FBS Remix",
    body: "This is a practice copy with made-up rooms. Tap around and test bookings; nothing gets sent to FBS. FBS Remix is unofficial and student-made, not an SMU service.",
  },
  "m-switch": {
    title: "Quick book or Board",
    body: "Quick book suggests free rooms for your time. Board shows every room's schedule at once.",
  },
  "m-quick": {
    title: "Find rooms fast",
    body: "Pick how long you need and when, then tap Find rooms.",
  },
  "m-board": {
    title: "Pick a free slot",
    body: "Each row is a room, split into half-hour blocks. Swiping scrolls the board.",
    tryIt: "Tap a free block. Tap a later one to make it longer, or touch and hold and then drag. The round knobs on the ends adjust it.",
    done: "Your time is picked. Tap Next to open the booking sheet.",
  },
  "m-booking": {
    title: "Fill in the booking",
    body: "The sheet starts with the time you picked. The cost updates as you go, and nothing is sent yet.",
    tryIt: "Type a purpose, then tap Review booking.",
    done: "This is the review: exactly what would be sent, before anything is. Tap Next for the last part.",
  },
  "m-terms": {
    title: "Accept SMU's terms, then confirm",
    body: "Every new booking shows SMU's terms of use and declaration word for word, unticked each time. Confirm booking stays off until you tick the box.",
    tryIt: "Tick the box, then tap Confirm booking.",
    done: "Booked, in practice only. With the extension, this is the moment it goes to FBS.",
  },
  "m-favourite": {
    title: "Star the rooms you like",
    body: "Starred rooms stay at the top of the board, and the Favourites filter shows only them.",
    tryIt: "Tap the star next to this room.",
    done: "Starred. Tap it again any time to take it off.",
  },
  "m-map": {
    title: "See rooms on Map",
    body: "Every bookable room is drawn on its floor plan.",
    tryIt: "Tap a room to see its week ahead.",
    done: "That is its week ahead. Free time picked there opens on the board, ready to book.",
  },
  "m-bookings": {
    title: "Manage My bookings",
    body: "All your bookings live here. Edit or cancel them, or add them to your calendar.",
  },
  "m-requests": {
    title: "Answer co-booker requests",
    body: "When a friend books a room with you, their request lands here, with the room, the day and time, and who asked.",
    tryIt: "Tap Accept or Decline on this one.",
    done: "Answered, in practice only. With the extension, your answer goes to FBS.",
  },
  "m-notices": {
    title: "Notices from SMU",
    body: "When SMU posts a notice, such as a closure, the megaphone shows a dot. Tap it to read them. These ones are made up.",
  },
  "m-account": {
    title: "Limits and settings",
    body: "Check your daily allowance, e-credits and theme here, or open the original FBS site.",
  },
  "m-finish": {
    title: "Now it is your turn",
    body: "Keep exploring the sample rooms. Your practice bookings disappear when you reload.",
  },
};

/** Words on the tour's own controls and the places it can be started from. */
export const TOUR_UI = {
  start: "Start tour",
  skip: "Skip",
  back: "Back",
  next: "Next",
  finish: "Keep exploring",
  /** e.g. "3 of 12" */
  counter: (n: number, total: number) => `${n} of ${total}`,
  /** Accessible name of the tour card. */
  label: "Tour of FBS Remix",
  /** In the account panel and the command palette. */
  replay: "Replay the tour",
  /** The strip shown across the top of the demo. */
  demoBadge: "Practice mode",
  demoNote: "Made-up rooms. Nothing gets booked.",
  backToSite: "Back to site",
  takeTour: "Take the tour",
  getExtension: "Get the extension",
  /** On a phone, where the strip is narrow. */
  getExtensionShort: "Install",
  /** The label riding on the animated pointer in the drag step. */
  dragHint: "Drag across",
  tapHint: "Tap here",
};
