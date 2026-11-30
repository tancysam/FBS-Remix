import { useQuery, useQueryClient } from "@tanstack/react-query";
import clsx from "clsx";
import { DoorOpen, Inbox, Keyboard, ListChecks, Map as MapIcon, Moon, RefreshCw, Search, Sun, Undo2 } from "lucide-react";
import { type ReactNode, useEffect, useRef, useState } from "react";
import { BoardPage } from "./features/board/BoardPage";
import type { BookingEditor } from "./features/booking/editor";
import { BookingRecentsProvider } from "./features/booking/BookingRecents";
import { BookingsPage } from "./features/bookings/BookingsPage";
import { CommandPalette } from "./features/CommandPalette";
import { AnnouncementsDialog, NoticesButton, useAnnouncements } from "./features/announcements/Announcements";
import { AccountChip } from "./features/limits/AccountChip";
import { MapPage } from "./features/map/MapPage";
import { RequestsPage } from "./features/requests/RequestsPage";
import { SignIn } from "./features/SignIn";
import { Welcome } from "./features/Welcome";
import { isStaff } from "./lib/account";
import { type Announcement, api, keys, type SessionInfo } from "./lib/api";
import { useHotkey, useSession } from "./lib/hooks";
import { showOriginalSite } from "./lib/host";
import { MOD } from "./lib/input";
import { goTo, type Page, pageLink, useRoute } from "./lib/route";
import { FINDER_VIEWS, useMobileView, useStored, useTheme } from "./lib/store";
import { Button, Dialog, EmptyState, IconButton, Kbd, Logo, Segmented, SlidingHighlight } from "./ui/kit";
import { Loading } from "./ui/Loading";

const NAV: { page: Page; label: string; icon: ReactNode; key: string }[] = [
  { page: "find", label: "Find a room", icon: <DoorOpen className="size-4" />, key: "1" },
  { page: "map", label: "Map", icon: <MapIcon className="size-4" />, key: "4" },
  { page: "bookings", label: "My bookings", icon: <ListChecks className="size-4" />, key: "2" },
  { page: "requests", label: "Requests", icon: <Inbox className="size-4" />, key: "3" },
];

const SHORTCUTS: [string[], string][] = [
  [[MOD.key, "K"], "Search rooms, days and pages"],
  [["1"], "Find a room"],
  [["2"], "My bookings"],
  [["3"], "Requests"],
  [["4"], "Map"],
  [["T"], "Jump to today"],
  [["←", "→"], "Previous or next day (outside the grid)"],
  [["["], "Show earlier hours"],
  [["]"], "Show later hours"],
  [["/"], "Filter rooms by name"],
  [["R"], "Refresh availability"],
  [["Arrows"], "Move between slots in the grid"],
  [["Shift", "Arrows"], "Lengthen or shorten the selected time"],
  [["Enter"], "Select the focused slot"],
  [["Esc"], "Close a panel or clear the selection"],
  [["?"], "Show this list"],
];

/** How many requests are waiting for an answer. */
function usePending(session?: SessionInfo) {
  const tasks = useQuery({
    queryKey: keys.tasks(),
    queryFn: () => api.tasks(),
    enabled: session?.signedIn === true,
    staleTime: 60_000,
    refetchInterval: 3 * 60_000,
  });
  return tasks.data?.tasks.length ?? 0;
}

const Badge = ({ count }: { count: number }) => (
  <span className="flex min-w-5 items-center justify-center rounded-full bg-danger px-1.5 text-[11px] leading-5 font-semibold text-white dark:text-bg" aria-hidden>
    {count}
  </span>
);

/** On a phone the pages sit in a labelled bar at the bottom, within reach of a thumb. */
function BottomNav({ session, page }: { session?: SessionInfo; page: Page }) {
  const pending = usePending(session);
  return (
    <nav aria-label="Main" data-tour="bottom-nav" className="flex shrink-0 gap-1 border-t border-line bg-surface px-2 pt-1.5 pb-[max(0.375rem,env(safe-area-inset-bottom))] sm:hidden">
      {NAV.map((item) => (
        <a
          key={item.page}
          href={pageLink(item.page)}
          aria-current={page === item.page ? "page" : undefined}
          aria-label={item.page === "requests" && pending > 0 ? `${item.label}, ${pending} waiting` : undefined}
          className={clsx(
            "relative isolate flex h-12 flex-1 flex-col items-center justify-center gap-0.5 rounded-control text-[11px] transition-colors",
            page === item.page ? "font-semibold text-brand" : "text-ink-2",
          )}
        >
          {page === item.page && <SlidingHighlight group="bottom-nav-pill" className="bg-brand-soft" />}
          {item.icon}
          {item.label}
          {item.page === "requests" && pending > 0 && (
            <span className="absolute top-0.5 left-1/2 ml-2">
              <Badge count={pending} />
            </span>
          )}
        </a>
      ))}
    </nav>
  );
}

function Header({
  session,
  page,
  onPalette,
  onHelp,
  announcements,
  onAnnouncements,
}: {
  session?: SessionInfo;
  page: Page;
  onPalette: () => void;
  onHelp: () => void;
  announcements: Announcement[];
  /** Opens every announcement, scrolled to this one. */
  onAnnouncements: (index: number) => void;
}) {
  const [theme, setTheme] = useTheme();
  const [view, setView] = useMobileView();
  const pending = usePending(session);
  const dark = theme === "dark" || (theme === "system" && document.documentElement.classList.contains("dark"));

  return (
    <header className="z-30 flex h-14 min-w-0 shrink-0 items-center gap-1.5 border-b border-line bg-surface px-3 sm:gap-3 sm:px-5">
      <a href={pageLink("find")} className="hidden shrink-0 items-center gap-2.5 rounded-control pr-1 font-semibold sm:flex" aria-label="FBS Remix, find a room">
        <Logo className="size-8" />
        <span className="hidden whitespace-nowrap xl:block">FBS Remix</span>
      </a>
      {page === "find" && session?.signedIn ? (
        <div data-tour="switch" className="min-w-0 sm:hidden">
          <Segmented label="How to find a room" className="w-48 max-w-full" value={view} options={FINDER_VIEWS} onChange={setView} />
        </div>
      ) : (
        <h1 className="px-1 text-[15px] font-semibold sm:hidden">{NAV.find((item) => item.page === page)?.label}</h1>
      )}
      <nav aria-label="Main" className="hidden items-center gap-1 sm:flex">
        {NAV.map((item) => (
          <a
            key={item.page}
            href={pageLink(item.page)}
            aria-current={page === item.page ? "page" : undefined}
            aria-label={item.page === "requests" && pending > 0 ? `${item.label}, ${pending} waiting` : item.label}
            title={item.label}
            className={clsx(
              "relative isolate flex h-10 shrink-0 items-center gap-2 rounded-control px-2.5 font-medium whitespace-nowrap transition-colors sm:px-3",
              page === item.page ? "text-brand" : "text-ink-2 hover:bg-surface-2 hover:text-ink",
            )}
          >
            {page === item.page && <SlidingHighlight group="header-nav-pill" className="bg-brand-soft" />}
            {item.icon}
            <span className={clsx("hidden", page === item.page ? "sm:block" : "lg:block")}>{item.label}</span>
            {item.page === "requests" && pending > 0 && <Badge count={pending} />}
          </a>
        ))}
      </nav>
      <div className="flex-1" />
      {/* Nothing on the right has a border, like the nav: search, SMU's notices, then who you are. */}
      <button
        type="button"
        onClick={onPalette}
        aria-label={`Search and commands (${MOD.name}+K)`}
        className="hidden h-10 shrink-0 items-center gap-2 rounded-control px-2.5 text-ink-2 transition-colors hover:bg-surface-2 hover:text-ink active:bg-line sm:flex"
      >
        <Search className="size-4" aria-hidden />
        <span className="hidden font-medium lg:inline">Search</span>
        <span className="hidden lg:inline">
          <Kbd>{MOD.key} K</Kbd>
        </span>
      </button>
      {session?.signedIn ? (
        <>
          <NoticesButton list={announcements} onOpen={onAnnouncements} />
          <span className="hidden h-6 w-px shrink-0 bg-line sm:block" aria-hidden />
          {/* The account's panel holds the theme, shortcuts and the way back to FBS. */}
          <AccountChip
            username={session.username}
            credits={isStaff(session) ? undefined : session.credits || undefined}
            staff={isStaff(session)}
            onHelp={onHelp}
            announcements={announcements.length}
            onAnnouncements={() => onAnnouncements(0)}
          />
        </>
      ) : (
        <>
          <span className="hidden sm:inline-flex">
            <IconButton label="Keyboard shortcuts (?)" onClick={onHelp}>
              <Keyboard className="size-4" />
            </IconButton>
          </span>
          <IconButton label="Show the original FBS site" onClick={showOriginalSite}>
            <Undo2 className="size-4" />
          </IconButton>
          <IconButton label={dark ? "Switch to light theme" : "Switch to dark theme"} onClick={() => setTheme(dark ? "light" : "dark")}>
            {dark ? <Sun className="size-4" /> : <Moon className="size-4" />}
          </IconButton>
        </>
      )}
    </header>
  );
}

/**
 * The frame around every page: header, the page itself, the bottom bar on a phone, and the palette and shortcut
 * list.
 */
function Shell({ info, session, body }: { info?: SessionInfo; session: { data?: SessionInfo; isFetching: boolean; isError: boolean }; body: ReactNode }) {
  const route = useRoute();
  const [palette, setPalette] = useState(false);
  const [help, setHelp] = useState(false);
  /** Which announcement the dialog opens on, or null while it is closed. */
  const [notice, setNotice] = useState<number | null>(null);
  const announcements = useAnnouncements(info?.signedIn === true && !session.isError);

  useHotkey((e) => {
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
      e.preventDefault();
      setPalette((open) => !open);
      return;
    }
    if (e.metaKey || e.ctrlKey || e.altKey || palette || help || notice !== null || document.querySelector('[role="dialog"]')) return;
    const nav = NAV.find((n) => n.key === e.key);
    if (nav) goTo(nav.page);
    else if (e.key === "?") setHelp(true);
  });

  return (
    <div className="flex h-full flex-col">
      <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:top-2 focus:left-2 focus:z-50 focus:rounded-control focus:bg-surface focus:px-3 focus:py-2">
        Skip to content
      </a>
      <Header
        session={info}
        page={route.page}
        onPalette={() => setPalette(true)}
        onHelp={() => setHelp(true)}
        announcements={announcements}
        onAnnouncements={setNotice}
      />
      <div id="main" className="flex min-h-0 flex-1 flex-col overflow-y-auto">
        <BookingRecentsProvider
          key={info?.signedIn ? info.username : undefined}
          account={info?.signedIn ? info.username : undefined}
          enabled={session.data?.signedIn === true && Boolean(session.data.username) && !session.isError && !session.isFetching}
        >
          {body}
        </BookingRecentsProvider>
      </div>
      <BottomNav session={info} page={route.page} />
      <Welcome />
      {palette && <CommandPalette onClose={() => setPalette(false)} />}
      {notice !== null && <AnnouncementsDialog list={announcements} start={notice} onClose={() => setNotice(null)} />}
      {help && (
        <Dialog title="Keyboard shortcuts" onClose={() => setHelp(false)}>
          <dl className="grid grid-cols-[auto_1fr] items-center gap-x-4 gap-y-2.5">
            {SHORTCUTS.map(([combo, what]) => (
              <div key={what} className="contents">
                <dt className="flex gap-1">
                  {combo.map((k) => (
                    <Kbd key={k}>{k}</Kbd>
                  ))}
                </dt>
                <dd className="text-ink-2">{what}</dd>
              </div>
            ))}
          </dl>
        </Dialog>
      )}
    </div>
  );
}

/** The signed-in tab owns the unfinished booking while its pages mount and unmount. */
function SignedInPage({ page }: { page: Page }) {
  const [editor, setEditor] = useState<BookingEditor | null>(null);
  const [sheet, setSheet] = useState(false);
  if (page === "map") return <MapPage />;
  if (page === "bookings") return <BookingsPage />;
  if (page === "requests") return <RequestsPage />;
  return <BoardPage editor={editor} setEditor={setEditor} sheet={sheet} setSheet={setSheet} />;
}

export function App() {
  const route = useRoute();
  const session = useSession();
  const [lastSession, setLastSession] = useStored<SessionInfo | null>("fbs.session", null);
  const client = useQueryClient();
  const before = useRef(lastSession);
  useEffect(() => {
    if (!session.data) return;
    // The room and filter lists belong to whoever fetched them, so a different person starts with none.
    const was = before.current?.username;
    if (was && session.data.username && was !== session.data.username) {
      client.removeQueries({ queryKey: ["rooms"] });
      client.removeQueries({ queryKey: ["filters"] });
    }
    before.current = session.data;
    setLastSession(session.data);
  }, [session.data, setLastSession, client]);
  const info = session.data;

  let body: ReactNode;
  if (!info && session.isPending) {
    body = (
      <div className="flex flex-1 items-center justify-center">
        <Loading title="Signing in to FBS…">Checking that you are still signed in on the FBS page.</Loading>
      </div>
    );
  } else if (!info) {
    body = (
      <EmptyState
        title="Cannot reach FBS right now"
        action={
          <Button icon={<RefreshCw className="size-4" />} busy={session.isFetching} onClick={() => void session.refetch()}>
            Try again
          </Button>
        }
      >
        {session.error?.message}
      </EmptyState>
    );
  } else if (!info.signedIn) {
    body = <SignIn session={info} />;
  } else {
    body = <SignedInPage page={route.page} />;
  }

  return <Shell info={info} session={session} body={body} />;
}
