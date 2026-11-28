import { useQuery } from "@tanstack/react-query";
import clsx from "clsx";
import { Ban, ChevronDown, Coins, Keyboard, Megaphone, Play, Undo2 } from "lucide-react";
import { useState } from "react";
import { api, keys } from "../../lib/api";
import { credits as creditText } from "../../lib/format";
import { demoUrl, showOriginalSite } from "../../lib/host";
import { useNow } from "../../lib/hooks";
import {
  anyReached,
  bookedByRoomDay,
  limitsOn,
  reached,
  type TypeDay,
  untouched,
} from "../../lib/limits";
import { type Theme, useTheme } from "../../lib/store";
import { durationLabel, friendlyDate } from "../../lib/time";
import { VERSION } from "../../lib/version";
import { Button, Chip, Kbd, Popover, Segmented, Spinner } from "../../ui/kit";

export const REPO = "https://github.com/tancysam/FBS-Remix";

/** GitHub's mark. Lucide no longer ships brand icons. */
export const GitHubMark = () => (
  <svg viewBox="0 0 16 16" className="size-4" fill="currentColor" aria-hidden>
    <path d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27.68 0 1.36.09 2 .27 1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.013 8.013 0 0 0 16 8c0-4.42-3.58-8-8-8z" />
  </svg>
);

const THEMES: { id: Theme; label: string }[] = [
  { id: "light", label: "Light" },
  { id: "dark", label: "Dark" },
  { id: "system", label: "System" },
];

/** Days with bookings shown as chips, today included. Later days are in My bookings. */
const MAX_DAYS = 5;

/** Your upcoming bookings by room and day, and the first `maxDays` days with any (today included). */
function useBookedRooms(maxDays: number) {
  const { today } = useNow();
  const mine = useQuery({
    queryKey: keys.bookings(),
    queryFn: () => api.bookings(),
    staleTime: 60_000,
  });
  const booked = bookedByRoomDay(mine.data?.bookings ?? [], today);
  const dates = [...new Set([today, ...booked.map((d) => d.date)])]
    .sort()
    .slice(0, maxDays);
  return { today, mine, booked, dates };
}

/** Today's most used room type, against its allowance: what the chip's meter shows. Empty when nothing is booked today. */
function useToday() {
  const { today, booked } = useBookedRooms(1);
  const day = limitsOn(booked, today);
  let most = { booked: 0, slots: 4 };
  for (const t of day.types) {
    const share = reached(t) ? 1 : t.used / t.slots;
    if (share > most.booked / most.slots)
      most = { booked: reached(t) ? t.slots : t.used, slots: t.slots };
  }
  return {
    ...most,
    reached: anyReached(day),
    full: day.types.filter(reached).map((t) => t.short),
  };
}

/**
 * The header's account button, borderless like the nav, in two lines: who is signed in, and below it a small
 * half-hour meter for today's most used room type with what it means ("Nothing booked today", "1 h left today",
 * or the type that is reached). It opens one panel with who is signed in, the credits, the daily limit of each room type, and the
 * app's own settings: theme, keyboard shortcuts and the way back to the original site.
 */
export function AccountChip({
  username,
  credits,
  staff,
  onHelp,
  announcements = 0,
  onAnnouncements,
}: {
  username?: string;
  credits?: string;
  staff: boolean;
  onHelp: () => void;
  /** How many announcements FBS has; the panel offers them only when there are some. */
  announcements?: number;
  onAnnouncements?: () => void;
}) {
  const [theme, setTheme] = useTheme();
  const demo = demoUrl();
  return (
    <Popover
      className="max-h-[calc(100dvh-4rem)] w-[340px] max-w-[calc(100vw-1rem)] overflow-y-auto"
      trigger={
        <button
          type="button"
          data-tour="account"
          className="flex h-11 shrink-0 items-center gap-2.5 rounded-control px-2.5 text-left transition-colors hover:bg-surface-2 active:bg-line"
        >
          <span className="flex min-w-0 flex-col leading-tight">
            {/* Who is signed in; the credits are in the panel. A phone has room only for the line below. */}
            {username && (
              <span className={clsx("max-w-[9rem] truncate text-[13px] font-medium text-ink", staff ? "block" : "hidden sm:block")}>
                {username}
                <span className="sr-only">, signed in</span>
              </span>
            )}
            {staff ? (
              <span className="hidden text-[11px] text-ink-3 sm:block">
                No daily limits
                <span className="sr-only">. Show your account, credits and settings</span>
              </span>
            ) : (
              <TodayLine />
            )}
          </span>
          <ChevronDown className="size-3.5 shrink-0 text-ink-3" aria-hidden />
        </button>
      }
    >
      {(close) => (
        <div className="flex flex-col gap-3 text-[13px]">
          {/* Who you are and what you have, in one block, so the limits below need no dividing lines. */}
          {(username || credits) && (
            <div className="flex items-center justify-between gap-3 rounded-control bg-surface-2 px-3 py-2.5">
              <div className="min-w-0">
                {username && (
                  <p className="flex items-center gap-1.5 font-medium">
                    <span
                      className="size-2 shrink-0 rounded-full bg-ok"
                      aria-hidden
                    />
                    <span className="truncate">{username}</span>
                  </p>
                )}
                <p className="text-xs text-ink-3">Signed in to FBS</p>
              </div>
              {credits && (
                <div className="shrink-0 text-right">
                  <p className="flex items-center justify-end gap-1 text-base font-semibold">
                    <Coins className="size-4 text-gold" aria-hidden />
                    {creditText(credits)}
                  </p>
                  <p className="text-xs text-ink-3">e-credits</p>
                </div>
              )}
            </div>
          )}
          <section className="flex flex-col gap-2">
            <h2 className="flex items-baseline justify-between gap-3">
              <span className="font-semibold">Daily limits</span>
              <span className="text-xs font-normal text-ink-3">Per room type</span>
            </h2>
            {staff ? (
              <p className="text-ink-2">FBS skips the daily limit check for staff accounts.</p>
            ) : (
              <DailyLimits />
            )}
          </section>
          <section aria-label="Settings" className="-mx-1 flex flex-col gap-0.5 border-t border-line pt-3">
            <div className="flex items-center justify-between gap-3 px-1 pb-1.5">
              <span className="font-semibold">Theme</span>
              <Segmented label="Theme" className="w-48" value={theme} options={THEMES} onChange={setTheme} />
            </div>
            {/* Shortcuts need a keyboard, so phones go without, as before. */}
            <Button
              variant="ghost"
              icon={<Keyboard className="size-4" aria-hidden />}
              className="hidden h-9 w-full justify-start rounded-inner px-2 font-normal sm:flex"
              onClick={() => {
                close();
                onHelp();
              }}
            >
              Keyboard shortcuts
              <span className="ml-auto">
                <Kbd>?</Kbd>
              </span>
            </Button>
            {demo && (
              <a href={demo} target="_blank" rel="noreferrer" onClick={close}
                className="k-btn k-btn-ghost h-9 w-full justify-start rounded-inner px-2 font-normal">
                <span className="k-btn-label">
                  <Play className="size-4" aria-hidden />
                  Demo<span className="sr-only">, opens in a new tab</span>
                </span>
              </a>
            )}
            {announcements > 0 && onAnnouncements && (
              <Button
                variant="ghost"
                icon={<Megaphone className="size-4" aria-hidden />}
                className="h-9 w-full justify-start rounded-inner px-2 font-normal"
                onClick={() => {
                  close();
                  onAnnouncements();
                }}
              >
                Announcements from SMU
                <span className="ml-auto text-ink-3 tabular-nums">{announcements}</span>
              </Button>
            )}
            <Button
              variant="ghost"
              icon={<Undo2 className="size-4" aria-hidden />}
              className="h-9 w-full justify-start rounded-inner px-2 font-normal"
              onClick={() => {
                close();
                showOriginalSite();
              }}
            >
              Show the original FBS site
            </Button>
          </section>
          <footer className="flex items-center justify-between gap-3 border-t border-line pt-3 text-xs text-ink-3">
            <div className="flex flex-col gap-1">
              <p>
                Made by{" "}
                <a
                  href="https://github.com/tancysam"
                  target="_blank"
                  rel="noreferrer"
                  className="font-medium text-ink-2 underline underline-offset-2 hover:text-ink active:text-ink"
                >
                  tancysam<span className="sr-only">, opens GitHub in a new tab</span>
                </a>{" "}
                with a healthy dose of procrastination from finals
              </p>
              {VERSION && <p className="tabular-nums">Version {VERSION}</p>}
            </div>
            <a
              href={REPO}
              target="_blank"
              rel="noreferrer"
              aria-label="FBS Remix on GitHub, opens in a new tab"
              title="FBS Remix on GitHub"
              className="grid size-8 shrink-0 place-items-center rounded-inner text-ink-2 transition-colors hover:bg-surface-2 hover:text-ink active:bg-surface-2"
            >
              <GitHubMark />
            </a>
          </footer>
        </div>
      )}
    </Popover>
  );
}

/** The chip's right half: today's meter, and "Limits" or "Reached". */
/** The chip's second line: today's most used room type as half-hour bars, and what that means in words. */
function TodayLine() {
  const { booked, slots, reached, full } = useToday();
  // Name the type that is used up, so the chip does not read as if every room were.
  const words = reached
    ? `${full.length === 1 ? full[0] : full.length} reached`
    : booked > 0
      ? `${durationLabel(slots - booked)} left today`
      : "Nothing booked today";
  const state = reached
    ? `${full.length === 1 ? full[0] : `${full.length} room types`} reached for today, other room types are still open`
    : booked > 0
      ? `${durationLabel(slots - booked)} left today in your most used room type`
      : "nothing booked today";
  return (
    <span className={clsx("flex items-center gap-1.5 text-[11px]", reached ? "font-semibold text-danger" : "text-ink-3")}>
      <span className="flex gap-0.5" aria-hidden>
        {Array.from({ length: slots }, (_, i) => (
          <span key={i} className={clsx("h-2.5 w-[5px] rounded-[2px]", i < booked ? (reached ? "bg-danger" : "bg-brand") : "bg-line-strong")} />
        ))}
      </span>
      {/* On a phone the bars speak alone, unless a limit is reached. */}
      <span className={clsx(!reached && "hidden sm:inline")} aria-hidden>
        {words}
      </span>
      <span className="sr-only">. Daily limits: {state}. Show your account, limits and settings</span>
    </span>
  );
}

function DailyLimits() {
  const { today, mine, booked, dates } = useBookedRooms(MAX_DAYS);
  const [picked, setPicked] = useState(today);
  const date = dates.includes(picked) ? picked : today;
  const day = limitsOn(booked, date);
  const used = day.types.filter((t) => t.rooms.length > 0);

  return (
    <div className="flex flex-col gap-3" aria-busy={mine.isPending}>
      {dates.length > 1 && (
        <div role="group" aria-label="Day" className="flex flex-wrap gap-1.5">
          {dates.map((d) => (
            <Chip
              key={d}
              on={d === date}
              onClick={() => setPicked(d)}
              className="h-7 px-2.5 text-xs"
            >
              {friendlyDate(d, today)}
              {anyReached(limitsOn(booked, d)) && (
                <>
                  <Ban className="size-3 text-danger" aria-hidden />
                  <span className="sr-only">, limit reached</span>
                </>
              )}
            </Chip>
          ))}
        </div>
      )}
      {mine.isPending && <Spinner label="Checking your bookings…" />}
      {mine.isError && (
        <p className="text-xs text-ink-3">Could not load bookings.</p>
      )}

      {used.length > 0 && (
        <ul className="flex flex-col gap-3">
          {used.map((t) => (
            <li key={t.key}>
              <TypeRow type={t} />
            </li>
          ))}
        </ul>
      )}
      {day.unknown.length > 0 && (
        <p className="text-xs text-ink-3">
          {day.unknown.map((r) => `${r.room} · limit unknown`).join(", ")}
        </p>
      )}

      {/* The types not touched that day still have their whole allowance: hours first, then the types. */}
      <div className="flex flex-col gap-1.5">
        <p className="text-xs text-ink-3">
          {used.length > 0 ? "Other room types" : `No bookings ${date === today ? "today" : "that day"}, all hours available`}
        </p>
        <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5">
          {untouched(day).map((r) => (
            <div key={r.hours} className="contents">
              <dt className="font-semibold tabular-nums">{r.hours}</dt>
              <dd className="text-ink-2">{r.names}</dd>
            </div>
          ))}
        </dl>
      </div>
    </div>
  );
}

/**
 * A room type you have booked that day: what is left of its allowance, over a bar that fills as you
 * book, with the rooms underneath. Used up turns red and says so.
 */
function TypeRow({ type: t }: { type: TypeDay }) {
  const used = Math.min(t.slots, t.used);
  const full = reached(t);
  const left = t.slots - used;
  const status = full ? "limit reached" : `${durationLabel(left)} left`;
  return (
    <>
      <p className="flex items-baseline justify-between gap-3">
        <span className="min-w-0 font-medium">{t.label}</span>
        <span
          className={clsx(
            "inline-flex shrink-0 items-center gap-1 font-semibold whitespace-nowrap tabular-nums",
            full && "text-danger",
          )}
        >
          {full && <Ban className="size-3.5 self-center" aria-hidden />}
          {full ? "Limit reached" : status}
        </span>
      </p>
      <div
        role="progressbar"
        aria-label={t.label}
        aria-valuemin={0}
        aria-valuemax={t.slots}
        aria-valuenow={full ? t.slots : used}
        aria-valuetext={`${durationLabel(used)} of ${durationLabel(t.slots)} booked, ${status}`}
        className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-surface-2"
      >
        <div
          className={clsx(
            "h-full rounded-full",
            full ? "bg-danger" : "bg-brand",
          )}
          style={{ width: `${full ? 100 : (used / t.slots) * 100}%` }}
        />
      </div>
      <p className="mt-1 truncate text-xs text-ink-3">
        {t.rooms
          .map((r) => `${r.room}${r.pending ? " (pending)" : ""}`)
          .join(", ")}
        {t.bookings !== undefined &&
          full &&
          t.count >= t.bookings &&
          used < t.slots &&
          ` · ${t.bookings} ${t.bookings === 1 ? "booking" : "bookings"} a day`}
      </p>
    </>
  );
}
