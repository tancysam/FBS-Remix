import { createContext, type ReactNode, useCallback, useContext, useMemo } from "react";
import type { CoBooker } from "../../lib/api";
import { useStored } from "../../lib/store";

interface Recents {
  recentPurposes: string[];
  recentPeople: CoBooker[];
}

const empty: Recents = { recentPurposes: [], recentPeople: [] };
const BookingRecents = createContext({
  ...empty,
  remember: (_purpose: string, _people: CoBooker[]) => {},
});

/**
 * Where an account's suggestions are kept. Each account has its own entry, so someone else signing in on this
 * browser never sees them. The unowned `fbs.purposes` and `fbs.cobookers` of earlier versions are removed in main.tsx.
 */
export const recentsKey = (account: string) => `fbs.recents.${account.trim().toLowerCase()}`;

/** What was stored, keeping only well-formed entries, so a damaged or older value cannot break the booking forms. */
export function cleanRecents(value: unknown): Recents {
  const v = (value ?? {}) as Partial<Record<keyof Recents, unknown>>;
  const purposes = Array.isArray(v.recentPurposes) ? v.recentPurposes : [];
  const people = Array.isArray(v.recentPeople) ? v.recentPeople : [];
  return {
    recentPurposes: purposes.filter((p): p is string => typeof p === "string" && p.trim() !== "").slice(0, 4),
    recentPeople: people
      .filter((p): p is CoBooker => typeof p?.id === "string" && p.id !== "" && typeof p.label === "string")
      .map((p) => ({ id: p.id, label: p.label, credits: typeof p.credits === "string" ? p.credits : "" }))
      .slice(0, 8),
  };
}

/** Adds a booking's purpose and people to the front of the lists, without repeats. */
export function addRecents(previous: Recents, purpose: string, people: CoBooker[]): Recents {
  const value = purpose.trim();
  return {
    recentPurposes: value ? [value, ...previous.recentPurposes.filter((p) => p !== value)].slice(0, 4) : previous.recentPurposes,
    recentPeople: people.length
      ? [...people, ...previous.recentPeople.filter((p) => !people.some((person) => person.id === p.id))].slice(0, 8)
      : previous.recentPeople,
  };
}

function AccountRecents({ account, enabled, children }: { account: string; enabled: boolean; children: ReactNode }) {
  const [stored, setStored] = useStored<unknown>(recentsKey(account), empty);
  const recents = useMemo(() => cleanRecents(stored), [stored]);
  const remember = useCallback(
    (purpose: string, people: CoBooker[]) => {
      if (enabled) setStored((previous: unknown) => addRecents(cleanRecents(previous), purpose, people));
    },
    [enabled, setStored],
  );
  return <BookingRecents.Provider value={{ ...(enabled ? recents : empty), remember }}>{children}</BookingRecents.Provider>;
}

/**
 * The purposes and co-bookers from the account's recent bookings, kept on this browser under that account
 * (see `recentsKey`). Without a signed-in account there are none, and nothing is kept.
 */
export function BookingRecentsProvider({ account, enabled, children }: { account?: string; enabled: boolean; children: ReactNode }) {
  if (!account) return <BookingRecents.Provider value={{ ...empty, remember: () => {} }}>{children}</BookingRecents.Provider>;
  return (
    <AccountRecents account={account} enabled={enabled}>
      {children}
    </AccountRecents>
  );
}

export function useBookingRecents() {
  return useContext(BookingRecents);
}
