import type { ApiError } from "../../lib/api";

/**
 * Sorts whatever went wrong while checking or confirming a booking into the
 * cases the panel can say something useful about.
 *
 * FBS explains a refused slot in one long sentence that repeats the room, date
 * and time the panel already shows, and buries the reason at the end, so its
 * reason is pulled out and tidied. A rule recognised here gets its own fix;
 * any other rule is shown in FBS's words.
 */
export type BookingProblem =
  /** FBS caps what one person may book of a room type. */
  | {
      kind: "limit";
      /** The cap, in half-hour slots. */
      slots: number;
      /** The most bookings, when FBS names a number. */
      bookings?: number;
      period: "day" | "week" | "month";
      reason: string;
    }
  /** A half hour in the selection is no longer free on the latest schedule. */
  | { kind: "taken"; time: string; status: string }
  /** The start time is in the past. */
  | { kind: "past" }
  /** FBS refused for a rule this app does not know. `reason` is FBS's own. */
  | { kind: "refused"; reason: string }
  | { kind: "signed-out"; message: string }
  /** FBS could not be reached, so nothing is known about the outcome. */
  | { kind: "offline"; message: string }
  /** Anything else: FBS answered oddly, or the app could not read it. */
  | { kind: "failed"; message: string };

type ErrorCode = ApiError["code"];

const REFUSED = /^FBS (?:would not allow this slot|said):\s*/i;
const BOILERPLATE = /^The specified booking of .*? is invalid due to (?:the )?following error:\s*/is;
// "more than 4.00 hours in a day", or "more than 1 bookings or 2.00 hours in a day".
const LIMIT = /not allowed to book more than\s+(?:(\d+)\s*bookings?\s+or\s+)?([\d.]+)\s*hours?\s+(?:in|per)\s+(?:a|one)\s+(day|week|month)/i;
// Thrown by `selectSlots` in src/fbs.ts.
const TAKEN = / is (unavailable|booked|pending|closed) at (\d{1,2}:\d{2}) on /;
const NO_SLOT = / has no (\d{1,2}:\d{2}) slot on /;
const PAST = / has already passed\.?$/;

export function explainBookingProblem(message: string, code?: ErrorCode): BookingProblem {
  if (code === "session") return { kind: "signed-out", message };
  if (code === "network") return { kind: "offline", message };

  const taken = TAKEN.exec(message);
  if (taken) return { kind: "taken", time: taken[2]!, status: taken[1]! };
  const missing = NO_SLOT.exec(message);
  if (missing) return { kind: "taken", time: missing[1]!, status: "unavailable" };
  if (PAST.test(message)) return { kind: "past" };

  if (!REFUSED.test(message)) return { kind: "failed", message };
  const reason = tidy(message.replace(REFUSED, "").replace(BOILERPLATE, ""));
  const limit = limitIn(reason);
  return limit ? { kind: "limit", ...limit, reason } : { kind: "refused", reason };
}

/** The hour cap a refusal from FBS names, in half-hour slots, if it names one. */
function limitIn(reason: string): { slots: number; bookings?: number; period: "day" | "week" | "month" } | undefined {
  const limit = LIMIT.exec(reason);
  const hours = limit ? Number(limit[2]) : NaN;
  if (!limit || !Number.isFinite(hours) || hours <= 0) return undefined;
  const period = limit[3]!.toLowerCase() as "day" | "week" | "month";
  return { slots: Math.floor(hours * 2), ...(limit[1] ? { bookings: Number(limit[1]) } : {}), period };
}

/** FBS's words with its form labels made plain and a full stop at the end. "Selected Facility" is the room type. */
function tidy(text: string): string {
  const plain = text
    .replace(/\bfor\s+(?:the\s+)?selected facility\b/gi, "for this type of room")
    .replace(/\bselected facility\b/gi, "this type of room")
    .replace(/\s+/g, " ")
    .trim();
  if (!plain) return "FBS did not say why.";
  const first = plain[0]!.toUpperCase() + plain.slice(1);
  return /[.!?]$/.test(first) ? first : `${first}.`;
}
