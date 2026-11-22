import { createContext, type ReactNode, useContext, useState } from "react";
import type { CoBooker } from "../../lib/api";

interface Recents {
  recentPurposes: string[];
  recentPeople: CoBooker[];
}

const empty: Recents = { recentPurposes: [], recentPeople: [] };
const BookingRecents = createContext({
  ...empty,
  remember: (_purpose: string, _people: CoBooker[]) => {},
});

/** App keys this provider by the current account so ending a session discards its suggestions. */
export function BookingRecentsProvider({ enabled, children }: { enabled: boolean; children: ReactNode }) {
  const [recents, setRecents] = useState(empty);
  const remember = (purpose: string, people: CoBooker[]) => {
    if (!enabled) return;
    const value = purpose.trim();
    setRecents((previous) => ({
      recentPurposes: value
        ? [value, ...previous.recentPurposes.filter((p) => p !== value)].slice(0, 4)
        : previous.recentPurposes,
      recentPeople: people.length
        ? [...people, ...previous.recentPeople.filter((p) => !people.some((person) => person.id === p.id))].slice(0, 8)
        : previous.recentPeople,
    }));
  };
  return <BookingRecents.Provider value={{ ...(enabled ? recents : empty), remember }}>{children}</BookingRecents.Provider>;
}

export function useBookingRecents() {
  return useContext(BookingRecents);
}
