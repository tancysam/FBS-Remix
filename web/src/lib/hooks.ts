import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { api, keys } from "./api";
import { sgtNow } from "./time";

/** Singapore "now", refreshed every 30 seconds so the time marker and past slots stay right. */
export function useNow() {
  const [now, setNow] = useState(() => sgtNow());
  useEffect(() => {
    const timer = setInterval(() => setNow(sgtNow()), 30_000);
    return () => clearInterval(timer);
  }, []);
  return now;
}

export function useSession() {
  return useQuery({
    queryKey: keys.session,
    queryFn: () => api.session(),
    staleTime: 60_000,
    refetchInterval: (query) => query.state.data?.signedIn ? 5 * 60_000 : false,
    refetchOnWindowFocus: false,
  });
}

/**
 * The account as the app last checked it, for parts that only need to know who is signed in. It never asks FBS
 * itself: `App` keeps the check going with `useSession`, and this follows what that finds.
 */
export function useAccount() {
  return useQuery({ queryKey: keys.session, queryFn: () => api.session(), enabled: false }).data;
}

/** After a booking change: credits, schedules, bookings and requests may all have moved. */
export function useRefreshAfterChange() {
  const client = useQueryClient();
  return () => {
    for (const queryKey of [keys.session, ["schedule"], ["bookings"], ["tasks"]]) void client.invalidateQueries({ queryKey });
  };
}

export function useDebounced<T>(value: T, ms: number): T {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setDebounced(value), ms);
    return () => clearTimeout(timer);
  }, [value, ms]);
  return debounced;
}

/** Runs `handler` for a key press anywhere on the page, except while typing in a field. */
export function useHotkey(handler: (e: KeyboardEvent) => void) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement | null;
      const typing = el && (el.tagName === "INPUT" || el.tagName === "TEXTAREA" || el.tagName === "SELECT" || el.isContentEditable);
      if (typing && !(e.metaKey || e.ctrlKey)) return;
      handler(e);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });
}

export function useMediaQuery(query: string): boolean {
  const [matches, setMatches] = useState(() => matchMedia(query).matches);
  useEffect(() => {
    const media = matchMedia(query);
    const onChange = () => setMatches(media.matches);
    media.addEventListener("change", onChange);
    return () => media.removeEventListener("change", onChange);
  }, [query]);
  return matches;
}

/**
 * `useModal` registers a dialog's close handler once, so Escape keeps the first `onClose`
 * it saw, which predates any later state such as a send in progress or its result. Route
 * through a ref so every close path (Escape, backdrop, X, Done) sees the latest state.
 */
export function useCloseRef(close: () => void) {
  const ref = useRef(close);
  ref.current = close;
  return () => ref.current();
}
