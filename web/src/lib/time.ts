/** Half-hour slot helpers. Index 0 is 00:00, index 47 is 23:30. FBS runs on Singapore time. */

const pad = (n: number) => String(n).padStart(2, "0");

export const indexToTime = (index: number): string => `${pad(Math.floor(index / 2))}:${index % 2 ? "30" : "00"}`;

export const timeToIndex = (time: string): number => {
  const [h = "0", m = "0"] = time.split(":");
  return Number(h) * 2 + (Number(m) >= 30 ? 1 : 0);
};

/** "1 h 30 min" for a number of half-hour slots. */
export function durationLabel(slots: number): string {
  const hours = Math.floor(slots / 2);
  const half = slots % 2 === 1;
  if (hours === 0) return "30 min";
  return half ? `${hours} h 30 min` : `${hours} h`;
}

export const addDays = (date: string, days: number): string =>
  new Date(Date.parse(`${date}T00:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10);

export const diffDays = (a: string, b: string): number =>
  Math.round((Date.parse(`${a}T00:00:00Z`) - Date.parse(`${b}T00:00:00Z`)) / 86_400_000);

const fmt = (options: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat("en-SG", { timeZone: "UTC", ...options });
const WEEKDAY = fmt({ weekday: "short" });
const DAY_MONTH = fmt({ day: "numeric", month: "short" });
const LONG = fmt({ weekday: "long", day: "numeric", month: "long" });

const asDate = (date: string) => new Date(`${date}T00:00:00Z`);

export const weekdayShort = (date: string) => WEEKDAY.format(asDate(date));
export const dayMonth = (date: string) => DAY_MONTH.format(asDate(date));
export const dayNumber = (date: string) => String(asDate(date).getUTCDate());
export const longDate = (date: string) => LONG.format(asDate(date));
export const isWeekend = (date: string) => [0, 6].includes(asDate(date).getUTCDay());

/** "Today", "Tomorrow" or "Fri 21 Nov", relative to `today`. */
export function friendlyDate(date: string, today: string): string {
  const diff = diffDays(date, today);
  if (diff === 0) return "Today";
  if (diff === 1) return "Tomorrow";
  if (diff === -1) return "Yesterday";
  return `${weekdayShort(date)} ${dayMonth(date)}`;
}

/** `friendlyDate` for the middle of a sentence: "tomorrow", but still "Tue 1 Dec". */
export function friendlyDateInText(date: string, today: string): string {
  const s = friendlyDate(date, today);
  return /^(Today|Tomorrow|Yesterday)$/.test(s) ? s.toLowerCase() : s;
}

export function timeAgo(ms: number, now = Date.now()): string {
  const s = Math.max(0, Math.round((now - ms) / 1000));
  if (s < 10) return "just now";
  if (s < 60) return `${s}s ago`;
  const m = Math.round(s / 60);
  return m < 60 ? `${m} min ago` : `${Math.round(m / 60)} h ago`;
}

/** Today's date and the current half-hour slot in Singapore, wherever the browser is. */
export function sgtNow(now = new Date()): { today: string; nowIndex: number; minutes: number } {
  const sgt = new Date(now.getTime() + 8 * 3600_000);
  const minutes = sgt.getUTCHours() * 60 + sgt.getUTCMinutes();
  return { today: sgt.toISOString().slice(0, 10), nowIndex: Math.floor(minutes / 30), minutes };
}
