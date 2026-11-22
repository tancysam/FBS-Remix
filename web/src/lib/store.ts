import { type Dispatch, type SetStateAction, useCallback, useEffect, useState, useSyncExternalStore } from "react";

/**
 * A value kept in localStorage and shared by every component that reads the
 * same key. Used for the things the app remembers for you: favourites,
 * recent searches, the last use type, the theme.
 */
const listeners = new Map<string, Set<() => void>>();
const cache = new Map<string, { raw: string | null; value: unknown }>();
/** Values that could not be written to storage; they still hold for this visit. */
const unsaved = new Map<string, string>();

function read<T>(key: string, fallback: T): T {
  let raw: string | null = null;
  try {
    raw = localStorage.getItem(key);
  } catch {
    // Storage can be blocked; the app then just forgets between visits.
  }
  raw = unsaved.get(key) ?? raw;
  const hit = cache.get(key);
  if (hit && hit.raw === raw) return hit.value as T;
  let value = fallback;
  if (raw !== null) {
    try {
      value = JSON.parse(raw) as T;
    } catch {
      value = fallback;
    }
  }
  cache.set(key, { raw, value });
  return value;
}

export function writeStored<T>(key: string, value: T): void {
  const raw = JSON.stringify(value);
  try {
    localStorage.setItem(key, raw);
    unsaved.delete(key);
  } catch {
    unsaved.set(key, raw);
  }
  listeners.get(key)?.forEach((fn) => fn());
}

export function useStored<T>(key: string, fallback: T): [T, (next: T | ((prev: T) => T)) => void] {
  const subscribe = useCallback(
    (fn: () => void) => {
      if (!listeners.has(key)) listeners.set(key, new Set());
      listeners.get(key)!.add(fn);
      const onStorage = (e: StorageEvent) => e.key === key && fn();
      window.addEventListener("storage", onStorage);
      return () => {
        listeners.get(key)?.delete(fn);
        window.removeEventListener("storage", onStorage);
      };
    },
    [key],
  );
  const value = useSyncExternalStore(subscribe, () => read(key, fallback));
  const set = useCallback(
    (next: T | ((prev: T) => T)) =>
      writeStored(key, typeof next === "function" ? (next as (prev: T) => T)(read(key, fallback)) : next),
    [key, fallback],
  );
  return [value, set];
}

/** Starred rooms, kept as `{id, name}` so they can be listed before any search runs. */
export interface Favourite {
  id: string;
  name: string;
}
const NO_FAVOURITES: Favourite[] = [];

export function useFavourites() {
  const [favourites, setFavourites] = useStored<Favourite[]>("fbs.favourites", NO_FAVOURITES);
  const toggle = useCallback(
    (room: Favourite) =>
      setFavourites((prev) => (prev.some((f) => f.id === room.id) ? prev.filter((f) => f.id !== room.id) : [...prev, room])),
    [setFavourites],
  );
  const isFavourite = useCallback((id: string) => favourites.some((f) => f.id === id), [favourites]);
  return { favourites, toggle, isFavourite };
}

/** The room finder is either a short form ("quick") or the full board. */
export type MobileView = "quick" | "board";
export const FINDER_VIEWS: { id: MobileView; label: string }[] = [
  { id: "quick", label: "Quick book" },
  { id: "board", label: "Board" },
];
export const useMobileView = () => useStored<MobileView>("fbs.mobileView", "quick");

export type Theme = "system" | "light" | "dark";

export function useTheme(): [Theme, (t: Theme) => void] {
  const [theme, setTheme] = useStored<Theme>("fbs.theme", "system");
  const apply = useCallback(
    (next: Theme) => {
      setTheme(next);
      const dark = next === "dark" || (next === "system" && matchMedia("(prefers-color-scheme: dark)").matches);
      document.documentElement.classList.toggle("dark", dark);
      document.documentElement.dataset["theme"] = dark ? "dark" : "light";
    },
    [setTheme],
  );
  return [theme, apply];
}

/**
 * State kept for this visit only (sessionStorage), for unfinished work that should still be there
 * after going to another page and back. Without a key it is plain state.
 */
export function useVisit<T>(key: string | undefined, fallback: T): [T, Dispatch<SetStateAction<T>>] {
  const [value, setValue] = useState<T>(() => {
    if (!key) return fallback;
    try {
      const raw = sessionStorage.getItem(key);
      return raw === null ? fallback : (JSON.parse(raw) as T);
    } catch {
      return fallback;
    }
  });
  useEffect(() => {
    if (!key) return;
    try {
      sessionStorage.setItem(key, JSON.stringify(value));
    } catch {
      // storage is blocked: the value lasts while the page is open
    }
  }, [key, value]);
  return [value, setValue];
}
