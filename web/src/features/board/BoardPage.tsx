import { useQueries, useQuery, useQueryClient } from "@tanstack/react-query";
import { DoorOpen, Search, RefreshCw, SearchX, Star, X } from "lucide-react";
import { type Dispatch, type SetStateAction, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { api, keys, type Option, type RoomDay, type RoomQuery, type ScheduleReply } from "../../lib/api";
import { useHotkey, useMediaQuery, useNow, useSession } from "../../lib/hooks";
import { PANEL_WIDTH, PHONE_QUERY, usePanelMode } from "../../lib/layout";
import { useParams } from "../../lib/route";
import { useFavourites, useMobileView, useStored, useVisit } from "../../lib/store";
import { addDays, durationLabel, friendlyDate, friendlyDateInText, indexToTime, timeAgo } from "../../lib/time";
import { Button, Chip, Dialog, EmptyState, IconButton, Notice, useToast } from "../../ui/kit";
import { Loading } from "../../ui/Loading";
import { BookingPanel } from "../booking/BookingPanel";
import { type BookingEditor, selectTime } from "../booking/editor";
import { PlanPanel } from "../booking/PlanPanel";
import { gridView, scrollGridTo } from "./scroll";
import { DateNav, FilterBar, LIST_STALE_MS, useFilterLists } from "./Filters";
import { Grid, type GridProps, type RowData } from "./Grid";

/** Filters whose change unpins the room opened from the map or a link. */
const FOCUS_RESETS = ["type", "building", "q"];
import {
  bookableCount,
  bookableRun,
  chunkPriority,
  dateOf,
  fittingStarts,
  isBookable,
  type Leg,
  myRanges,
  type Need,
  needOf,
  openRange,
  partsDone,
  planAcrossRooms,
  rangeLabel,
  readPick,
  type Selection,
  waitFor,
} from "./model";
import { QuickBook } from "./QuickBook";
import { ChainSteps } from "./ChainSteps";
import { Legend } from "./Legend";
import { RoomDialog } from "./RoomDialog";

const CHUNK = 10;
const DEFAULT_RANGE = { first: 16, last: 44 };
const SEARCH_KEYS = ["building", "level", "type", "capacity", "equipment"] as const;
const NO_SEARCH: Record<string, string> = {};

const chunk = <T,>(items: T[], size: number): T[][] => {
  const out: T[][] = [];
  for (let i = 0; i < items.length; i += size) out.push(items.slice(i, i + size));
  return out;
};

export function BoardPage({ editor, setEditor, sheet, setSheet }: {
  editor: BookingEditor | null;
  setEditor: Dispatch<SetStateAction<BookingEditor | null>>;
  sheet: boolean;
  setSheet: (open: boolean) => void;
}) {
  const [params, setParams] = useParams();
  const clock = useNow();
  const client = useQueryClient();
  const toast = useToast();
  const { favourites, isFavourite, toggle } = useFavourites();
  const [lastSearch, setLastSearch] = useStored<Record<string, string>>("fbs.lastSearch", NO_SEARCH);
  const [receipt, setReceipt] = useState<BookingEditor | null>(null);
  const active = receipt ?? editor;
  const selection = active?.selection ?? null;
  /** True once the selected time has been booked, so its slots turning "booked" is expected. */
  const [booked, setBooked] = useState(false);
  /** The day the chain of rooms was selected. */
  const selectedOn = useRef("");
  const dateRef = useRef("");
  /** A chain of rooms being booked together; it takes the place of the single selection. */
  const [plan, setPlanState] = useState<Leg[] | null>(null);
  const setSelection = useCallback((next: Selection | null) => {
    setBooked(false);
    setReceipt(null);
    const day = dateRef.current;
    setEditor((previous) => selectTime(previous, day, next));
    if (next) setPlanState(null);
  }, [setEditor]);
  const setPlan = useCallback((next: Leg[] | null) => {
    setBooked(false);
    selectedOn.current = dateRef.current;
    setPlanState(next);
    if (next) {
      setReceipt(null);
      setEditor(null);
    }
  }, [setEditor]);
  const [wholeDay, setWholeDay] = useStored("fbs.board.wholeDay", false);
  const mobile = useMediaQuery(PHONE_QUERY);
  const panelMode = usePanelMode();
  const [mobileView, setMobileView] = useMobileView();
  const quick = mobile && mobileView === "quick";
  const [finderOpen, setFinderOpen] = useState(false);
  useEffect(() => {
    if (mobile) setFinderOpen(false);
  }, [mobile]);
  /**
   * The finder shows nothing until its button is pressed, so options can be set first. The dialog starts over
   * each time it is opened; on a phone, where the finder is the page, its results are still there after going
   * to another page and back.
   */
  const [finderRan, setFinderRan] = useVisit("fbs.quick.ran", false);
  useEffect(() => {
    if (!quick && !finderOpen) setFinderRan(false);
  }, [quick, finderOpen, setFinderRan]);
  // On a phone the finder replaces the board, so nothing needs loading until the person asks.
  const waiting = quick && !finderRan;
  /** True while a drag that began with the booking panel closed is still held; the panel opens on release. */
  const [dragging, setDragging] = useState(false);
  const [legend, setLegend] = useState(false);
  /** The board's scrolling element; the hours shown are wherever it is scrolled to. */
  const [grid, setGrid] = useState<HTMLDivElement | null>(null);
  const [openRoom, setOpenRoom] = useState<Option | null>(null);
  /** Time chosen in a room's week view or on the map page, waiting for its day to load on the board. */
  const [pendingPick, setPendingPick] = useState<{ roomId: string; from: number; to: number } | null>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const freshUntil = useRef(0);

  const date = dateOf(params, clock.today);
  dateRef.current = date;
  const favOnly = params["fav"] === "1";
  const focusId = params["focus"];
  /**
   * The filters' way to change the address. A new facility type, building or name search means the person is
   * looking for something else, so the room opened from the map or a link is unpinned. A new day keeps it.
   */
  const setFilterParams = useCallback(
    (patch: Record<string, string | undefined>, replace?: boolean) =>
      setParams(FOCUS_RESETS.some((key) => key in patch) ? { ...patch, focus: undefined } : patch, replace),
    [setParams],
  );
  /** "Any duration" shows every room; otherwise rooms with no slot of the wanted length are left out. */
  const anyDuration = (params["dur"] ?? "any") === "any";
  const need: Need = useMemo(() => needOf(params), [params]);
  /** A click selects the one half hour under it; dragging, or the panel, makes it longer. */
  const pickSlots = 1;

  const session = useSession();
  const building = params["building"];
  const filters = useFilterLists(building);

  // First visit: start from the last search, or from group study rooms, so the board is never empty.
  const defaulted = useRef(false);
  const hasSearch = SEARCH_KEYS.some((k) => params[k]);
  useEffect(() => {
    if (defaulted.current || hasSearch || favOnly) return;
    // The last search needs nothing from FBS, so it is applied before the filter lists arrive.
    if (Object.keys(lastSearch).length > 0) {
      defaulted.current = true;
      return setParams(lastSearch);
    }
    if (!filters.data) return;
    defaulted.current = true;
    const types = filters.data.facilityTypes;
    const start = types.find((t) => /group study/i.test(t.name)) ?? types[0];
    if (start) setParams({ type: start.id });
    else if (filters.data.buildings[0]) setParams({ building: filters.data.buildings[0].id });
  }, [filters.data, hasSearch, favOnly, lastSearch, setParams]);
  useEffect(() => {
    if (!hasSearch) return;
    defaulted.current = true;
    const now = Object.fromEntries(SEARCH_KEYS.filter((k) => params[k]).map((k) => [k, params[k]!]));
    if (JSON.stringify(now) !== JSON.stringify(lastSearch)) setLastSearch(now);
  }, [hasSearch, params, lastSearch, setLastSearch]);

  const canSearch = Boolean(params["building"] || params["level"] || params["type"]);
  const roomQuery: RoomQuery = { date, building: params["building"], level: params["level"], type: params["type"], capacity: params["capacity"], equipment: params["equipment"] };
  // The room list for these filters is kept by the service. A kept list is shown at once, so availability
  // can start loading while an older one is checked again, which takes several requests and so waits its turn.
  const roomsKey = SEARCH_KEYS.map((k) => params[k] ?? "").join("|");
  const [roomProgress, setRoomProgress] = useState<{ key: string; done: number; total: number }>();
  const progress = roomProgress?.key === roomsKey ? roomProgress : undefined;
  const rooms = useQuery({
    queryKey: keys.rooms(roomQuery),
    queryFn: async () => {
      const key = roomsKey;
      try {
        return await api.rooms(roomQuery, {
          priority: api.remembered.rooms(roomQuery) ? "idle" : "visible",
          onProgress: (done, total) => setRoomProgress({ key, done, total }),
        });
      } finally {
        setRoomProgress((p) => (p?.key === key ? undefined : p));
      }
    },
    enabled: canSearch && !favOnly && !waiting,
    staleTime: LIST_STALE_MS,
    initialData: () => {
      const hit = api.remembered.rooms(roomQuery);
      return hit && { rooms: hit.rooms };
    },
    initialDataUpdatedAt: () => api.remembered.rooms(roomQuery)?.at,
  });
  const bookings = useQuery({ queryKey: keys.bookings(), queryFn: () => api.bookings(), staleTime: 60_000 });

  // Favourites, and a room opened from elsewhere, stay pinned to the top whatever the filters say.
  const found = useMemo(() => (favOnly ? [] : (rooms.data?.rooms ?? [])), [favOnly, rooms.data]);
  const pinned = useMemo(() => {
    const list: Option[] = [...favourites];
    if (focusId && !list.some((r) => r.id === focusId)) list.unshift(found.find((r) => r.id === focusId) ?? { id: focusId, name: "" });
    return list;
  }, [favourites, focusId, found]);

  // Rooms are loaded ten at a time, which is as many as FBS returns per request.
  const chunks = useMemo(() => {
    const inResults = new Set(found.map((r) => r.id));
    return [...chunk(pinned.filter((r) => !inResults.has(r.id)).map((r) => r.id), CHUNK), ...chunk(found.map((r) => r.id), CHUNK)];
  }, [pinned, found]);
  const combine = useCallback((results: { data?: ScheduleReply; error: Error | null; isFetching: boolean }[]) => {
    const days = new Map<string, RoomDay>();
    let oldest = Infinity;
    for (const r of results) {
      if (!r.data) continue;
      oldest = Math.min(oldest, r.data.fetchedAt);
      for (const room of r.data.rooms) days.set(room.id, room);
    }
    return {
      days,
      oldest,
      errors: results.map((r) => r.error?.message),
      loaded: results.filter((r) => r.data).length,
      /** Some chunk has either arrived or failed. */
      settled: results.some((r) => r.data || r.error),
      fetching: results.some((r) => r.isFetching),
    };
  }, []);
  const schedules = useQueries({
    queries: chunks.map((ids, i) => ({
      queryKey: keys.schedule(date, ids),
      queryFn: ({ signal }) => api.schedule(date, ids, Date.now() < freshUntil.current, chunkPriority(i), signal),
      staleTime: 45_000,
      retry: false,
      enabled: !waiting,
    })),
    combine,
  });
  // The board is a wait screen until the first chunk has settled this visit, and never when availability was already here.
  const [firstDone, setFirstDone] = useState(() =>
    client.getQueryCache().findAll({ queryKey: ["schedule"] }).some((q) => q.queryKey[1] !== "week" && q.state.data !== undefined),
  );
  if (schedules.settled && !firstDone) setFirstDone(true);

  const errorByRoom = useMemo(() => {
    const map = new Map<string, string>();
    chunks.forEach((ids, i) => {
      const message = schedules.errors[i];
      if (message) for (const id of ids) map.set(id, message);
    });
    return map;
  }, [chunks, schedules.errors]);

  const myBookings = bookings.data?.bookings;
  const toRow = useCallback(
    (room: Option): RowData => {
      const day = schedules.days.get(room.id);
      const name = room.name || day?.name || "Room";
      return {
        id: room.id,
        name,
        day,
        error: day ? undefined : errorByRoom.get(room.id),
        fits: day ? fittingStarts(day.cells, date, clock, need) : [],
        mine: myBookings ? myRanges(myBookings, room.id, name, date) : [],
      };
    },
    [schedules.days, errorByRoom, date, clock, need, myBookings],
  );

  const text = (params["q"] ?? "").trim().toLowerCase();
  const fitOnly = !anyDuration;
  const heldRooms = useMemo(
    () => new Set([...(selection ? [selection.roomId] : []), ...(plan ?? []).map((leg) => leg.roomId), ...(focusId ? [focusId] : [])]),
    [selection, plan, focusId],
  );
  const sort = params["sort"] ?? "";
  const { sections, hidden, total, candidates, ready } = useMemo(() => {
    const pinnedIds = new Set(pinned.map((r) => r.id));
    const matchesText = (row: RowData) => !text || row.name.toLowerCase().includes(text);
    const keep = (row: RowData) => !fitOnly || !row.day || row.fits.length > 0 || heldRooms.has(row.id);
    const top = pinned.map(toRow).filter(matchesText);
    let rest = found.filter((r) => !pinnedIds.has(r.id)).map(toRow).filter(matchesText);
    const all = top.length + rest.length;
    if (sort) {
      // Rooms still loading keep their place at the end, so rows do not jump about while the board fills in.
      const score = (row: RowData) =>
        !row.day ? Infinity : sort === "soonest" ? (row.fits[0] ?? 99) : -bookableCount(row.day.cells, date, clock, need);
      rest = rest.map((row, i) => ({ row, i, s: score(row) })).sort((a, b) => a.s - b.s || a.i - b.i).map((x) => x.row);
    }
    const shownTop = top.filter(keep);
    const shownRest = rest.filter(keep);
    const out: GridProps["sections"] = [];
    // A room opened from the map or a link is pinned too, but it is not a favourite, so it gets its own heading,
    // with a button to unpin it. It also lets go by itself when the filters change or it has been booked.
    const opened = shownTop.filter((row) => row.id === focusId && !favourites.some((f) => f.id === row.id));
    const starred = shownTop.filter((row) => !opened.includes(row));
    if (opened.length) out.push({ title: "Opened room", rows: opened, onClear: () => setParams({ focus: undefined }), clearLabel: "Unpin this room" });
    if (starred.length) out.push({ title: "Favourites", rows: starred });
    if (shownRest.length) out.push({ title: "Matching rooms", rows: shownRest });
    const candidates = [...top, ...rest];
    return { sections: out, hidden: all - shownTop.length - shownRest.length, total: all, candidates, ready: candidates.filter((r) => r.day).length };
  }, [pinned, found, toRow, text, fitOnly, heldRooms, sort, date, clock, need, focusId, favourites, setParams]);

  const range = useMemo(() => openRange(schedules.days.values(), DEFAULT_RANGE), [schedules.days]);
  const fitting = useMemo(() => sections.reduce((n, s) => n + s.rows.filter((r) => r.fits.length > 0).length, 0), [sections]);

  const shiftWindow = useCallback(
    (slots: number) => grid && scrollGridTo(grid, range.first, Math.round(gridView(grid, range.first).first) + slots),
    [grid, range.first],
  );
  // When no single room is free long enough, a chain of rooms back to back may still cover the time.
  const loaded = schedules.loaded >= chunks.length;
  const chain = useMemo(() => {
    if (!loaded || candidates.length === 0 || candidates.some((r) => r.fits.length > 0)) return undefined;
    const rooms = candidates.flatMap((r) => (r.day ? [{ id: r.id, name: r.name, cells: r.day.cells }] : []));
    const legs = planAcrossRooms(rooms, date, clock, need);
    return legs && legs.length > 1 ? legs : undefined;
  }, [loaded, candidates, date, clock, need]);

  const selectedDay = selection ? schedules.days.get(selection.roomId) : undefined;
  const bounds = selection && selectedDay ? bookableRun(selectedDay.cells, selection.from, date, clock) : undefined;
  // The booking panel shows once the chosen time is settled; on a phone, once the bar's Continue opens the sheet.
  const showBooking = !!active && !!selection && active.date === date && !dragging && !!(bounds || booked) && (panelMode !== "sheet" || sheet);
  // A drawer lies over the right of the board, so the hours under it do not count as on screen.
  const covered = panelMode === "drawer" && (plan || showBooking) ? PANEL_WIDTH : 0;
  // Whatever is being booked stays on the board, even when its time is changed from the panel.
  const held = plan ? { from: plan[0]!.from, to: plan.at(-1)!.to } : selection;
  const heldFrom = held?.from;
  const heldTo = held?.to;
  // The board gets narrower when the booking panel opens beside it, so this runs again whenever its width changes,
  // and again when a drawer opens over it.
  useEffect(() => {
    if (!grid || heldFrom === undefined || heldTo === undefined) return;
    // Brought back into view with up to an hour before it, rather than pushed against the right edge,
    // which on a narrow board would fill the view with the night before.
    const reveal = () => {
      const view = gridView(grid, range.first);
      const { first } = view;
      const size = Math.max(1, view.size - covered / view.cw);
      if (heldFrom >= first && heldTo <= first + size) return;
      const fits = heldTo - heldFrom <= size;
      scrollGridTo(grid, range.first, fits ? Math.max(heldTo - size, heldFrom - 2) : heldFrom);
    };
    reveal();
    const observer = new ResizeObserver(reveal);
    observer.observe(grid);
    return () => observer.disconnect();
  }, [grid, range.first, heldFrom, heldTo, covered]);

  // Keep the selection honest: if a refresh shows part of it was taken, say so and drop it.
  useEffect(() => {
    if (!selection) return;
    if (active?.date !== date) return setSelection(null);
    if (!selectedDay || booked) return;
    for (let i = selection.from; i < selection.to; i++) {
      if (!isBookable(selectedDay.cells, i, date, clock)) {
        setSelection(null);
        toast({ tone: "info", text: `${selection.roomName} is no longer free at ${indexToTime(i)}. Pick another time.` });
        return;
      }
    }
  }, [active?.date, selection, selectedDay, booked, date, clock, toast, setSelection]);

  // The same for a chain: every leg must still be free until it has been booked.
  useEffect(() => {
    if (!plan) return;
    if (selectedOn.current !== date) return setPlan(null);
    if (booked) return;
    const taken = plan.find((leg) => {
      const day = schedules.days.get(leg.roomId);
      if (!day) return false;
      for (let i = leg.from; i < leg.to; i++) if (!isBookable(day.cells, i, date, clock)) return true;
      return false;
    });
    if (!taken) return;
    setPlan(null);
    toast({ tone: "info", text: `${taken.roomName} is no longer free for ${rangeLabel(taken.from, taken.to)}. Pick again.` });
  }, [plan, booked, schedules.days, date, clock, toast, setPlan]);

  // Time chosen on the map page arrives in the address with its room ("pick=18-21", or one slot as "pick=18").
  // It is taken once, and needs the board to be showing.
  const picked = params["pick"];
  useEffect(() => {
    if (!picked) return;
    const range = readPick(picked);
    if (focusId && range) {
      setMobileView("board");
      setPendingPick({ roomId: focusId, ...range });
    }
    setParams({ pick: undefined });
  }, [picked, focusId, setParams, setMobileView]);

  // Chosen time is selected once its day has loaded, and the booking panel opens on it: the choice was already made.
  useEffect(() => {
    if (!pendingPick) return;
    const day = schedules.days.get(pendingPick.roomId);
    if (!day) return;
    const run = bookableRun(day.cells, pendingPick.from, date, clock);
    if (run) {
      setSelection({ roomId: day.id, roomName: day.name, from: pendingPick.from, to: Math.min(pendingPick.to, run.to) });
      setSheet(true);
    } else {
      toast({ tone: "info", text: `${day.name} is no longer free at ${indexToTime(pendingPick.from)}. Pick another time.` });
    }
    setPendingPick(null);
  }, [pendingPick, schedules.days, date, clock, setSelection, toast]);

  const setDate = useCallback((next: string) => setParams({ date: next === clock.today ? undefined : next }, false), [setParams, clock.today]);
  const refresh = useCallback(() => {
    freshUntil.current = Date.now() + 20_000;
    void client.invalidateQueries({ queryKey: ["schedule"] });
    void client.invalidateQueries({ queryKey: ["bookings"] });
  }, [client]);
  const retryRoom = useCallback(
    (roomId: string) => {
      const ids = chunks.find((c) => c.includes(roomId));
      if (ids) void client.refetchQueries({ queryKey: keys.schedule(date, ids) });
    },
    [chunks, client, date],
  );
  const toggleFavourite = useCallback(
    (room: Option) => {
      const adding = !isFavourite(room.id);
      toggle(room);
      toast({ tone: "ok", text: adding ? `${room.name} added to favourites.` : `${room.name} removed from favourites.`, action: { label: "Undo", run: () => toggle(room) } });
    },
    [isFavourite, toggle, toast],
  );

  useHotkey((e) => {
    if (e.metaKey || e.ctrlKey || e.altKey || document.querySelector('[role="dialog"]')) return;
    const target = e.target as HTMLElement | null;
    // Single-letter shortcuts stay off while the booking panel has focus, so a stray key cannot change the day.
    if (target?.closest?.("aside") && e.key !== "Escape") return;
    const inGrid = target?.closest?.('[role="grid"]');
    // A segmented control moves its own selection with the arrow keys; the press must not also move the day.
    const inSegmented = Boolean(target?.closest?.('[role="radiogroup"]'));
    if (e.key === "Escape" && selection) setSelection(null);
    else if (e.key === "Escape" && plan) setPlan(null);
    else if (e.key === "[") shiftWindow(-4);
    else if (e.key === "]") shiftWindow(4);
    else if (e.key === "t" || e.key === "T") setDate(clock.today);
    else if (e.key === "r" || e.key === "R") refresh();
    else if (e.key === "/") {
      e.preventDefault();
      searchRef.current?.focus();
    } else if (!inGrid && !inSegmented && e.key === "ArrowRight") setDate(addDays(date, 1));
    else if (!inGrid && !inSegmented && e.key === "ArrowLeft" && date > clock.today) setDate(addDays(date, -1));
  });

  const loading = !loaded && schedules.fetching;
  const wait = waitFor("availability", { sessionKnown: Boolean(session.data), onScreen: !quick });
  // With nothing pinned the wait screen already says so; this is for a board that has favourites on it meanwhile.
  const searching = canSearch && !favOnly && !rooms.data && rooms.isFetching && pinned.length > 0;
  const rechecking = canSearch && !favOnly && Boolean(rooms.data) && rooms.isFetching;
  const chainButton = chain && (
    <Button size="sm" variant="primary" onClick={() => setPlan(chain)}>
      Book across {chain.length} rooms
    </Button>
  );
  const between = need.from > 0 || need.to < 48 ? ` between ${indexToTime(need.from)} and ${indexToTime(need.to)}` : "";
  const needText = `${durationLabel(need.slots)}${between}`;
  const freeText = anyDuration ? `a free slot${between}` : `${needText} free`;

  /** True when the search ran and there are rooms to show, on the board or in the quick results. */
  let searched = false;
  let content: React.ReactNode;
  if (!favOnly && !canSearch && filters.data) {
    content = (
      <EmptyState icon={<DoorOpen className="size-6" />} title="Choose a facility type or a building">
        FBS cannot list every room on campus at once. Pick either one above and all matching rooms appear on one page.
      </EmptyState>
    );
  } else if (!favOnly && !canSearch && filters.isError && !filters.data && sections.length === 0) {
    content = (
      <EmptyState title="No rooms to show yet" action={<Button icon={<RefreshCw className="size-4" />} onClick={() => void filters.refetch()}>Try again</Button>}>
        The filter lists did not load, so there is nothing to choose from yet.
      </EmptyState>
    );
  } else if (rooms.isError && !rooms.data) {
    content = (
      <EmptyState title="Could not load the rooms" action={<Button icon={<RefreshCw className="size-4" />} onClick={() => void rooms.refetch()}>Try again</Button>}>
        {rooms.error.message}
      </EmptyState>
    );
  } else if (favOnly && favourites.length === 0) {
    content = (
      <EmptyState icon={<Star className="size-6" />} title="No favourite rooms yet" action={<Button onClick={() => setParams({ fav: undefined })}>Show all rooms</Button>}>
        Star a room in the list and it will stay at the top of the board, whatever you search for.
      </EmptyState>
    );
  } else if (sections.length === 0 && !favOnly && (canSearch ? rooms.isPending : filters.isPending)) {
    const w = canSearch ? waitFor("rooms", { progress }) : waitFor("filters");
    content = <Loading title={w.title}>{w.detail}</Loading>;
  } else if (sections.length === 0) {
    searched = true;
    content = (
      <EmptyState
        icon={<SearchX className="size-6" />}
        title={total === 0 ? "No rooms match these filters" : `No room has ${freeText}`}
        action={
          hidden > 0 ? (
            <div className="flex w-full max-w-sm flex-col gap-3">
              {chain && <ChainSteps legs={chain} />}
              <div className="flex flex-wrap justify-center gap-2">
                {chain && (
                  <Button variant="primary" onClick={() => setPlan(chain)}>
                    Book across {chain.length} rooms
                  </Button>
                )}
                <Button onClick={() => setParams({ dur: undefined })}>Show all {total} rooms anyway</Button>
              </div>
            </div>
          ) : (
            <Button onClick={() => setParams({ q: undefined, capacity: undefined, equipment: undefined, level: undefined })}>Clear the extra filters</Button>
          )
        }
      >
        {total === 0
          ? "Try another building or facility type, or remove a filter."
          : chain && hidden > 0
            ? `${chain.length} rooms back to back would cover it.`
            : `Try a shorter time, a wider time range, or ${friendlyDateInText(addDays(date, 1), clock.today)}.`}
      </EmptyState>
    );
  } else {
    searched = true;
    content = (
      <>
        <Grid
        date={date}
        clock={clock}
        sections={sections}
        need={need}
        pickSlots={pickSlots}
        range={range}
        windowed={mobile || !wholeDay}
        compact={mobile}
        scrollRef={setGrid}
        selection={selection}
        plan={plan}
        onSelect={(next) => {
          setSheet(false);
          setSelection(next);
        }}
        onDragging={(on) => setDragging(on && !selection)}
        isFavourite={isFavourite}
        onToggleFavourite={toggleFavourite}
        onOpenRoom={setOpenRoom}
        onRetry={retryRoom}
        focusId={focusId}
        endInset={covered}
        />
      </>
    );
    if (!firstDone) content = <Loading title={wait.title}>{wait.detail}</Loading>;
  }

  // Pinned rooms remain visible on the board, but a suggestion must meet the active room filters.
  const finderRows = useMemo(() => {
    const ids = new Set((favOnly ? favourites : found).map((room) => room.id));
    return candidates.filter((row) => ids.has(row.id));
  }, [favOnly, favourites, found, candidates]);
  const finderReady = finderRows.filter((row) => row.day).length;
  const finderLoading = searching || (!favOnly && canSearch && rooms.isPending) ||
    (schedules.fetching && finderReady < finderRows.length);
  const finderChain = chain?.every((leg) => finderRows.some((row) => row.id === leg.roomId)) ? chain : undefined;
  const quickBook = (
    <QuickBook
      wide={!mobile}
      date={date}
      clock={clock}
      range={range}
      params={params}
      setParams={setFilterParams}
      need={need}
      searchRef={searchRef}
      rows={finderRows}
      loading={finderLoading}
      wait={wait}
      problem={searched ? undefined : content}
      isFavourite={isFavourite}
      chain={finderChain}
      onPlan={() => {
        setFinderOpen(false);
        if (finderChain) setPlan(finderChain);
      }}
      onPick={(pick) => {
        setFinderOpen(false);
        setSheet(true);
        setSelection({ roomId: pick.roomId, roomName: pick.roomName, from: pick.from, to: pick.to });
      }}
      onShowBoard={() => setMobileView("board")}
      ran={finderRan}
      onRun={() => setFinderRan(true)}
      draftKey={quick ? "fbs.quick.draft" : undefined}
    />
  );

  // A drawer covers the board alone, below the filters, so they stay in reach while a booking is open.
  const drawerOverBoard = panelMode === "drawer" && !quick;
  const panels = (
    <>
      {plan && (
        <PlanPanel
          key={plan.map((leg) => `${leg.roomId}@${leg.from}-${leg.to}`).join("|")}
          legs={plan}
          date={date}
          today={clock.today}
          mode={panelMode}
          onBooked={() => setBooked(true)}
          onClose={() => setPlan(null)}
          onFindRoom={(leg) => {
            setPlan(null);
            setParams({ dur: String(leg.to - leg.from), from: String(leg.from), to: String(leg.to) });
          }}
        />
      )}
      {showBooking && active && selection && (
        <BookingPanel
          mode={panelMode}
          fields={active.fields}
          onFields={(patch) => setEditor((current) => current && current.date === date && current.selection.roomId === selection.roomId
            ? { ...current, fields: { ...current.fields, ...patch } } : current)}
          selection={selection}
          date={date}
          today={clock.today}
          bounds={bounds ?? selection}
          onChange={setSelection}
          onBooked={() => {
            setBooked(true);
            setReceipt(active);
            setEditor((current) => current === active ? null : current);
          }}
          onClose={() => {
            // Once the opened room has been booked, it has done its job and goes back to its usual place.
            if (booked && selection.roomId === focusId) setParams({ focus: undefined });
            setSelection(null);
          }}
        />
      )}
    </>
  );

  return (
    <div className="relative flex min-h-0 flex-1">
      <section className="flex min-w-0 flex-1 flex-col" aria-label="Find a room">
        {quick ? (
          quickBook
        ) : (
        <>
        <div className="flex flex-col gap-2.5 border-b md:gap-4 border-line bg-surface px-3 py-2.5 sm:px-5">
          <div className="flex items-center gap-2">
            <div className="min-w-0 flex-1">
              <DateNav date={date} today={clock.today} onChange={setDate} />
            </div>
            {!mobile && <Button data-tour="finder" icon={<Search className="size-4" />} aria-haspopup="dialog" onClick={() => setFinderOpen(true)}>Find me a room</Button>}
          </div>
          <FilterBar
            params={params}
            setParams={setFilterParams}
            filters={filters.data}
            listsCurrent={!filters.isPlaceholderData}
            searchRef={searchRef}
            trailing={
              <Chip on={wholeDay} onClick={() => setWholeDay(!wholeDay)} title={wholeDay ? "Go back to 12 hours at a time" : "Show every hour of the day at once"}>
                Whole day
              </Chip>
            }
          />
          {filters.isError && <Notice tone="danger">Could not load the filter lists. {filters.error.message}</Notice>}
        </div>
        {!quick && loaded && total > 0 && fitting === 0 && sections.length > 0 && (
          <div className="border-b border-line px-3 py-2 sm:px-5">
            <Notice
              tone="warn"
              title={chain && !plan ? `No single room has ${freeText}, but ${chain.length} rooms back to back do` : undefined}
              action={
                <div className="flex shrink-0 flex-col gap-1.5 sm:flex-row">
                  {!plan && chainButton}
                  <Button size="sm" onClick={() => setDate(addDays(date, 1))}>See {friendlyDateInText(addDays(date, 1), clock.today)}</Button>
                </div>
              }
            >
              {chain && !plan ? (
                <ChainSteps legs={chain} className="mt-1" />
              ) : (
                <>No room has {freeText} {date === clock.today ? "for the rest of today" : "on this day"}. Try a shorter time or another day.</>
              )}
            </Notice>
          </div>
        )}
        <div className="relative flex min-h-0 flex-1 flex-col">
          {content}
          {drawerOverBoard && panels}
        </div>
        <footer className="flex shrink-0 flex-col gap-x-3 gap-y-1 border-t border-line bg-surface px-3 py-1.5 sm:px-5 md:flex-row md:items-center">
          <div className="hidden md:block">
            <Legend />
          </div>
          <div className="hidden flex-1 md:block" />
          <div className="flex min-w-0 items-center justify-between gap-3">
          <p className="min-w-0 text-xs text-ink-2" role="status" aria-live="polite">
            {searching ? (
              <>Showing your favourites while FBS lists the other matching rooms… {partsDone(progress)}</>
            ) : loading && chunks.length > 0 ? (
              <>Loading availability, {ready} of {total} rooms…</>
            ) : errorByRoom.size > 0 ? (
              <>Some availability could not be updated. Choose Refresh to try again.</>
            ) : total > 0 ? (
              <>
                <strong className="font-semibold text-ink">{fitting}</strong> of {total} rooms have {freeText}
                {!quick && hidden > 0 && <>, {hidden} hidden</>}
                <span className="hidden text-ink-3 md:inline"> · Updated {Number.isFinite(schedules.oldest) ? timeAgo(schedules.oldest) : "just now"}</span>
              </>
            ) : null}
            {rechecking && !(loading && chunks.length > 0) && (
              <span className="text-ink-3">{total > 0 && " · "}Checking the room list is still up to date…</span>
            )}
          </p>
          <div className="flex shrink-0 items-center">
          <Button size="sm" variant="ghost" className="md:hidden" aria-haspopup="dialog" onClick={() => setLegend(true)}>
            Legend
          </Button>
          <Button size="sm" variant="ghost" icon={<RefreshCw className={`size-3.5 ${schedules.fetching ? "animate-spin" : ""}`} />} onClick={refresh} title="Refresh availability (R)" aria-label="Refresh availability">
            <span className="hidden sm:inline">Refresh</span>
          </Button>
          </div>
          </div>
        </footer>
        </>
        )}
        {panelMode === "sheet" && selection && !sheet && (bounds || booked) && (
          <div data-tour="selected" className="rise flex shrink-0 items-center gap-2 border-t border-line-strong bg-surface py-2 pr-3 pl-4 shadow-pop" role="region" aria-label="Selected time">
            <div className="min-w-0 flex-1">
              <p className="truncate font-semibold">{selection.roomName}</p>
              <p className="text-xs text-ink-2">
                {friendlyDate(date, clock.today)}, {indexToTime(selection.from)} to {indexToTime(selection.to)} · {durationLabel(selection.to - selection.from)}
              </p>
              {/* Two taps choose a length; say so while only one half hour is chosen and there is more free beside it. */}
              {selection.to - selection.from === 1 && bounds && bounds.to - bounds.from > 1 && (
                <p className="text-xs text-ink-3">Tap a later free slot to make it longer</p>
              )}
            </div>
            <IconButton label="Clear the selection" onClick={() => setSelection(null)}>
              <X className="size-4" />
            </IconButton>
            <Button variant="primary" size="lg" onClick={() => setSheet(true)}>
              Continue
            </Button>
          </div>
        )}
      </section>
      {finderOpen && !mobile && (
        <Dialog title="Find me a room" wide onClose={() => setFinderOpen(false)}>
          {quickBook}
        </Dialog>
      )}
      {legend && (
        <Dialog title="Legend" onClose={() => setLegend(false)}>
          <Legend />
        </Dialog>
      )}
      {!drawerOverBoard && panels}
      {openRoom && (
        <RoomDialog
          key={openRoom.id}
          room={openRoom}
          from={date}
          onClose={() => setOpenRoom(null)}
          onPick={(pick) => {
            setOpenRoom(null);
            setPendingPick({ roomId: openRoom.id, from: pick.from, to: pick.to });
            setParams({ date: pick.date === clock.today ? undefined : pick.date, focus: openRoom.id }, false);
          }}
        />
      )}
    </div>
  );
}
