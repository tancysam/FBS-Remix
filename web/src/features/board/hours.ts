/** Reads the text FBS sends about a room: opening-hours lines such as "Mon-Fri:08:30 - 22:30" or "PH:08:30 - 17:00", and its charges. */

export interface HoursRow {
  /** "Mon–Fri", "Sat", "Public holidays". */
  days: string;
  /** "08:30–22:30", or whatever FBS wrote when it is not two times. */
  time: string;
  /** The weekdays the line is about, 0 for Sunday to 6 for Saturday. Empty for public holidays and for days that could not be read. */
  covers: number[];
}

const WEEK = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"];
const dayIndex = (word: string) => WEEK.indexOf(word.trim().slice(0, 3).toLowerCase());

/** The weekdays in "Mon-Fri", "Sat" or "Sat, Sun". A range may run over the weekend ("Fri-Mon"). */
function weekdays(text: string): number[] {
  const out: number[] = [];
  for (const part of text.split(/[,&/]|\band\b/i)) {
    const [from, to] = part.split(/[-–]|\bto\b/i).map(dayIndex);
    if (from === undefined || from < 0 || (to !== undefined && to < 0)) return [];
    for (let i = from; ; i = (i + 1) % 7) {
      out.push(i);
      if (i === (to ?? from)) break;
    }
  }
  return out;
}

export function readHours(line: string): HoursRow {
  const split = /^\s*([^\d:]+?)\s*:\s*(.+?)\s*$/.exec(line);
  if (!split) return { days: "", time: line.trim(), covers: [] };
  const [, days = "", rest = ""] = split;
  const span = /^(\d{1,2}:\d{2})\s*[-–]\s*(\d{1,2}:\d{2})$/.exec(rest);
  return {
    days: /^ph$/i.test(days) ? "Public holidays" : days.replace(/\s*-\s*/g, "–"),
    time: span ? `${span[1]}–${span[2]}` : rest,
    covers: weekdays(days),
  };
}

/** The weekday of a date written YYYY-MM-DD, 0 for Sunday to 6 for Saturday. */
export const weekdayOf = (date: string) => new Date(`${date}T00:00:00Z`).getUTCDay();

/**
 * FBS names every charge with its unit, "Term Non-Peak (per hour)". When all of a room's charges have the same
 * unit it is said once, in `unit`, and taken off each item, so the names are short enough to stay on one line.
 */
export function readCharges(charges: { id: string; name: string }[]): { unit: string; rows: { item: string; price: string }[] } {
  const parts = charges.map((c) => /^(.*\S)\s*\(([^()]+)\)\s*$/.exec(c.id));
  const unit = parts[0]?.[2]?.trim() ?? "";
  const shared = unit !== "" && parts.every((p) => p?.[2]?.trim().toLowerCase() === unit.toLowerCase());
  return {
    unit: shared ? unit : "",
    rows: charges.map((c, i) => ({ item: (shared ? parts[i]![1]! : c.id) || "Charge", price: c.name })),
  };
}
