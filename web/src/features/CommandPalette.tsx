import { useQueryClient } from "@tanstack/react-query";
import clsx from "clsx";
import { CalendarDays, CornerDownLeft, DoorOpen, Inbox, ListChecks, Map as MapIcon, Moon, Search, Star, Sun } from "lucide-react";
import { type ReactNode, useMemo, useRef, useState } from "react";
import type { Option } from "../lib/api";
import { useNow } from "../lib/hooks";
import { goTo } from "../lib/route";
import { useFavourites, useTheme } from "../lib/store";
import { addDays, dayMonth, weekdayShort } from "../lib/time";
import { Kbd, useModal } from "../ui/kit";

interface Command {
  id: string;
  group: string;
  label: string;
  hint?: string;
  icon: ReactNode;
  run: () => void;
}

/** Ctrl/Cmd+K: jump to a page, a day or a room by typing a few letters. */
export function CommandPalette({ onClose }: { onClose: () => void }) {
  const ref = useRef<HTMLDivElement>(null);
  const [text, setText] = useState("");
  const [index, setIndex] = useState(0);
  const client = useQueryClient();
  const { favourites } = useFavourites();
  const [theme, setTheme] = useTheme();
  const { today } = useNow();
  useModal(ref, onClose);

  const commands = useMemo<Command[]>(() => {
    const find = (params: Record<string, string>) => () => {
      goTo("find", params);
    };
    const rooms = new Map<string, Option>();
    for (const [, data] of client.getQueriesData<{ rooms: Option[] }>({ queryKey: ["rooms"] })) {
      for (const room of data?.rooms ?? []) rooms.set(room.id, room);
    }
    for (const f of favourites) rooms.delete(f.id);
    const dark = document.documentElement.classList.contains("dark");
    return [
      { id: "find", group: "Go to", label: "Find a room", icon: <DoorOpen className="size-4" />, run: () => goTo("find") },
      { id: "map", group: "Go to", label: "Map", icon: <MapIcon className="size-4" />, run: () => goTo("map") },
      { id: "bookings", group: "Go to", label: "My bookings", icon: <ListChecks className="size-4" />, run: () => goTo("bookings") },
      { id: "requests", group: "Go to", label: "Requests", icon: <Inbox className="size-4" />, run: () => goTo("requests") },
      ...Array.from({ length: 7 }, (_, i) => {
        const date = addDays(today, i);
        const name = i === 0 ? "Today" : i === 1 ? "Tomorrow" : weekdayShort(date);
        return {
          id: `day-${i}`,
          group: "Show availability on",
          label: `${name}, ${dayMonth(date)}`,
          icon: <CalendarDays className="size-4" />,
          run: find({ date }),
        };
      }),
      ...favourites.map((f) => ({
        id: `fav-${f.id}`,
        group: "Favourite rooms",
        label: f.name,
        icon: <Star className="size-4" />,
        run: find({ focus: f.id }),
      })),
      ...[...rooms.values()].map((r) => ({
        id: `room-${r.id}`,
        group: "Rooms",
        label: r.name,
        icon: <DoorOpen className="size-4" />,
        run: find({ focus: r.id }),
      })),
      {
        id: "theme",
        group: "Settings",
        label: dark ? "Switch to light theme" : "Switch to dark theme",
        hint: theme === "system" ? "Following your device" : undefined,
        icon: dark ? <Sun className="size-4" /> : <Moon className="size-4" />,
        run: () => setTheme(dark ? "light" : "dark"),
      },
    ];
  }, [client, favourites, today, theme, setTheme]);

  const shown = useMemo(() => {
    const words = text.toLowerCase().split(/\s+/).filter(Boolean);
    const hits = commands.filter((c) => words.every((w) => `${c.group} ${c.label}`.toLowerCase().includes(w)));
    // An empty box lists the short groups only; rooms appear once you type.
    return (words.length ? hits : hits.filter((c) => c.group !== "Rooms")).slice(0, 40);
  }, [commands, text]);
  const active = Math.min(index, Math.max(shown.length - 1, 0));

  const run = (command?: Command) => {
    if (!command) return;
    onClose();
    command.run();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center bg-black/40 p-4 pt-[12vh]" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div ref={ref} role="dialog" aria-modal="true" aria-label="Search and commands" className="flex max-h-[70vh] w-full max-w-xl flex-col overflow-hidden rounded-surface border border-line bg-surface shadow-pop">
        <div className="flex items-center gap-3 border-b border-line px-4">
          <Search className="size-4 text-ink-3" aria-hidden />
          <input
            data-autofocus
            value={text}
            onChange={(e) => {
              setText(e.target.value);
              setIndex(0);
            }}
            onKeyDown={(e) => {
              if (e.key === "ArrowDown") {
                e.preventDefault();
                setIndex(Math.min(active + 1, shown.length - 1));
              } else if (e.key === "ArrowUp") {
                e.preventDefault();
                setIndex(Math.max(active - 1, 0));
              } else if (e.key === "Enter") {
                e.preventDefault();
                run(shown[active]);
              }
            }}
            role="combobox"
            aria-expanded="true"
            aria-controls="palette-list"
            aria-activedescendant={shown[active] ? `cmd-${shown[active].id}` : undefined}
            placeholder="Search rooms, days and pages"
            className="h-12 min-w-0 flex-1 bg-transparent text-[15px] outline-none placeholder:text-ink-3"
          />
          <Kbd>Esc</Kbd>
        </div>
        <ul id="palette-list" role="listbox" className="scroll-thin min-h-0 flex-1 overflow-y-auto p-2">
          {shown.length === 0 && <li className="px-3 py-6 text-center text-ink-2">Nothing matches "{text}".</li>}
          {shown.map((c, i) => (
            <li key={c.id} role="presentation">
              {(i === 0 || shown[i - 1]!.group !== c.group) && (
                <p className="px-3 pt-2 pb-1 text-[11px] font-semibold tracking-wide text-ink-3 uppercase">{c.group}</p>
              )}
              <button
                type="button"
                id={`cmd-${c.id}`}
                role="option"
                aria-selected={i === active}
                tabIndex={-1}
                ref={i === active ? (el) => el?.scrollIntoView({ block: "nearest" }) : undefined}
                onMouseMove={() => setIndex(i)}
                onClick={() => run(c)}
                className={clsx("flex w-full items-center gap-3 rounded-inner px-3 py-2 text-left", i === active ? "bg-brand-soft text-brand" : "text-ink")}
              >
                <span className="text-ink-3">{c.icon}</span>
                <span className="min-w-0 flex-1 truncate">{c.label}</span>
                {c.hint && <span className="text-xs text-ink-3">{c.hint}</span>}
                {i === active && <CornerDownLeft className="size-3.5 opacity-60" aria-hidden />}
              </button>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
