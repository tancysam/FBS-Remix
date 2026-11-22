/**
 * An e-credit amount for display, to two decimal places. FBS sends amounts like
 * "24.500000000000000"; only what is shown is rounded, never what is compared or sent.
 * Anything that is not a number is shown as FBS sent it.
 */
export function credits(value: string | number | null | undefined): string {
  if (value === null || value === undefined) return "";
  const raw = String(value).trim();
  const n = Number(raw);
  return raw !== "" && Number.isFinite(n) ? n.toFixed(2) : raw;
}
