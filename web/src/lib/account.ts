import type { SessionInfo } from "./api";
import { credits as creditText } from "./format";

/**
 * What FBS does differently for staff, as its own pages do it (read from FBSM's scripts, 30 Nov 2026).
 * Every one of them tests the account type against "Staff" and nothing else:
 * - the schedule's Next button sends the credit check only when the type is not "Staff" (`src/fbs.ts` does the same);
 * - a booking's cost is labelled "Booking Fee" and shown as "$1.50" for staff, "Booking Credits Deducted" for anyone else;
 * - the menu has no Credit Ledger for staff, so they are never shown an e-credit balance.
 * That one check is also where FBS refuses a booking past a room type's daily allowance (lib/limits.ts), so staff are
 * held to neither.
 * FBS's pages never compare a fee with a balance themselves. Holding a booking back for want of e-credits is this
 * board's own check, made before FBS is asked, so it must leave out the accounts FBS does not hold to e-credits.
 */
type Account = Pick<SessionInfo, "userType" | "credits"> | undefined;

export const isStaff = (account: Account): boolean => account?.userType === "Staff";

/** The e-credits a booking is paid from. NaN when there are none to count: staff, or FBS did not report a balance. */
export function creditBalance(account: Account): number {
  // An empty balance means FBS did not report one, not that it is zero.
  return !isStaff(account) && account?.credits ? Number(account.credits) : NaN;
}

/** Whether a booking costing `cost` should be stopped here because it is more than the e-credits the account has. */
export function shortOfCredits(cost: number, account: Account): boolean {
  const balance = creditBalance(account);
  return Number.isFinite(cost) && Number.isFinite(balance) && cost > balance;
}

type Amount = string | number | null | undefined;
type Unit = "credits" | "e-credits";

/** A booking's cost in words: dollars for staff, as FBS shows it, and e-credits for anyone else. */
export function feeText(amount: Amount, account: Account, unit: Unit = "credits"): string {
  return feesText([amount], account, "", unit);
}

/** Several costs in one sentence: "$5.00 + $3.00" for staff, and "5.00 + 3.00 credits" for anyone else. */
export function feesText(amounts: Amount[], account: Account, separator: string, unit: Unit = "credits"): string {
  return isStaff(account)
    ? amounts.map((amount) => `$${creditText(amount)}`).join(separator)
    : `${amounts.map(creditText).join(separator)} ${unit}`;
}
