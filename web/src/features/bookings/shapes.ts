import type { MyBooking } from "../../lib/api";
import { timeToIndex } from "../../lib/time";

/** Untyped record the server passes through for previews and results (see src/fbs.ts). */
export type Rec = Record<string, unknown>;

export const str = (v: unknown): string => (v === null || v === undefined ? "" : String(v));

export const listOf = (v: unknown): Rec[] => {
  if (Array.isArray(v)) return v as Rec[];
  const l = (v as { List?: unknown } | undefined)?.List;
  return Array.isArray(l) ? (l as Rec[]) : [];
};

export const isCancelled = (b: MyBooking) => /cancel|withdraw/i.test(b.status);

export const slotsOf = (b: Pick<MyBooking, "start" | "end">) => timeToIndex(b.end) - timeToIndex(b.start);

/** The fields we display, pulled out of a booking record — `MyBooking` keys or raw FBS keys (`current`/`proposed`/`still_active`). */
export function describeRecord(r: Rec) {
  return {
    facility: str(r["facility"]) || str(r["SpaceName"]),
    date: str(r["date"]) || str(r["DateText"]).slice(0, 10),
    start: str(r["start"]) || str(r["StartTime"]),
    end: str(r["end"]) || str(r["EndTime"]),
    purpose: str(r["purpose"]) || str(r["Purpose"]),
    useType: str(r["use_type"]) || str(r["UseTypeName"]),
    fee: str(r["fee"]) || str(r["BookingFee"]),
    coBookers: (Array.isArray(r["co_bookers"]) ? (r["co_bookers"] as string[]).map(str) : listOf(r["CoBookersList"]).map((c) => str(c["NameandEmail"]))).filter(Boolean),
    reference: str(r["reference"]) || str(r["BookingReferenceNo"]),
    recipient: str(r["BookingForName"]) || str(r["BookingForNameValue"]),
  };
}

/**
 * Fee answers come back as option lists (`[{id, name}]`, keyed by booking id)
 * or as a raw `{ List: [{ObjectID, ObjectName}] }` result. This reads either.
 */
export function feeById(v: unknown): Map<string, string> {
  const fees = new Map<string, string>();
  for (const f of Array.isArray(v) ? (v as Rec[]) : listOf(v)) {
    const id = str(f["id"] ?? f["ObjectID"]);
    const name = str(f["name"] ?? f["ObjectName"]);
    if (id || name) fees.set(id, name);
  }
  return fees;
}

/**
 * Whether a fee is something to pay. FBS writes nothing as "", "0", "0.00" or "0.000000000000000", so the number is
 * compared, not the text. Words in place of an amount count as a charge: a fee is never hidden for being unreadable.
 */
export const isCharge = (fee: string): boolean => Number(fee) !== 0;

/** Free text the API echoed back, e.g. `fbs_messages` on cancel. */
export const messagesOf = (v: unknown): string[] =>
  (Array.isArray(v) ? v : listOf(v)).map((m) => (typeof m === "object" && m !== null ? str((m as Rec)["name"] ?? (m as Rec)["ObjectName"]) : str(m))).filter(Boolean);
