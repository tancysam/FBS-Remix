import clsx from "clsx";
import { Bookmark, CalendarDays, ChevronLeft, ChevronRight, SlidersHorizontal, Star, X } from "lucide-react";
import { useQuery } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { api, type Filters, idList, idText, keys } from "../../lib/api";
import { useMediaQuery } from "../../lib/hooks";
import { useStored } from "../../lib/store";
import { addDays, dayNumber, diffDays, durationLabel, indexToTime, isWeekend, longDate, weekdayShort } from "../../lib/time";
import { Button, Chip, ChipMultiSelect, ChipSelect, DateButton, Dialog, IconButton, Input, MultiSelect, SearchField, Select, SlidingHighlight } from "../../ui/kit";

type Params = Record<string, string>;

/** How long the service counts a saved room list or filter list as current. */
export const LIST_STALE_MS = 24 * 3600_000;

/**
 * The building, level and facility type lists. A list kept from an earlier visit shows at once; one older than a day is checked again behind it, when nothing else is waiting.
 * `buildings` is the building filter, one ID or several. Levels belong to one building, so the lists are that building's only when exactly one is chosen, and the whole campus's otherwise.
 */
export function useFilterLists(buildings: string | undefined) {
  const ids = idList(buildings);
  const building = ids.length === 1 ? ids[0] : undefined;
  return useQuery({
    queryKey: keys.filters(building),
    queryFn: () => api.filters(building, api.remembered.filters(building) ? "idle" : "normal"),
    staleTime: LIST_STALE_MS,
    initialData: () => api.remembered.filters(building)?.filters,
    initialDataUpdatedAt: () => api.remembered.filters(building)?.at,
    placeholderData: (prev) => prev,
  });
}
type SetParams = (patch: Record<string, string | undefined>, replace?: boolean) => void;

/** People book one day at a time, so a week is enough; "Pick a date" reaches further. */
const DAYS_SHOWN = 7;

const weekFormat = new Intl.DateTimeFormat("en-SG", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });

export function DateNav({ date, today, onChange }: { date: string; today: string; onChange: (date: string) => void }) {
  // The first page begins today. Each following page starts exactly seven days later.
  const page = Math.floor(Math.max(0, diffDays(date, today)) / DAYS_SHOWN);
  const start = addDays(today, page * DAYS_SHOWN);
  const days = Array.from({ length: DAYS_SHOWN }, (_, i) => addDays(start, i));
  const weekLabel = weekFormat.formatRange(new Date(start), new Date(days[DAYS_SHOWN - 1]!));
  const strip = useRef<HTMLDivElement>(null);
  const focusDay = useRef(false);
  useEffect(() => {
    if (!focusDay.current) return;
    focusDay.current = false;
    strip.current?.querySelector<HTMLButtonElement>('[aria-pressed="true"]')?.focus();
  }, [date]);

  return (
    // The week's range is the label of the date button, right after the days: nothing comes after it,
    // so the days stay put when the range gets longer.
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
      <p className="sr-only" aria-live="polite">{weekLabel}</p>
      <div data-tour="date" className="flex min-w-0 basis-full items-center gap-1 xl:basis-auto">
        <IconButton label="Previous week" disabled={page === 0} onClick={() => onChange(addDays(date, -DAYS_SHOWN))}>
          <ChevronLeft className="size-4" />
        </IconButton>
        <div ref={strip} role="group" aria-label="Booking date" className="grid min-w-0 flex-1 grid-cols-7 gap-0.5 sm:flex-none sm:gap-1">
          {days.map((day) => (
            <button
              key={day}
              type="button"
              aria-current={day === today ? "date" : undefined}
              aria-pressed={day === date}
              aria-label={`${longDate(day)}${day === today ? ", today" : ""}`}
              onClick={() => onChange(day)}
              onKeyDown={(e) => {
                if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
                e.preventDefault();
                e.stopPropagation();
                const next = addDays(day, e.key === "ArrowLeft" ? -1 : 1);
                if (next < today) return;
                if (next === date) strip.current?.querySelector<HTMLButtonElement>('[aria-pressed="true"]')?.focus();
                else {
                  focusDay.current = true;
                  onChange(next);
                }
              }}
              className={clsx(
                "relative isolate flex h-14 min-w-0 flex-col items-center justify-center gap-0.5 rounded-control text-[11px] leading-tight tabular-nums transition-colors sm:w-11",
                day === date ? "font-semibold text-brand-ink" : "hover:bg-surface-2 active:bg-surface-2",
                // Weekends are greyed out, but never today.
                day !== date && day !== today && isWeekend(day) && "text-ink-3",
              )}
            >
              {day === date && <SlidingHighlight group="date-pill" className="bg-brand" />}
              <span>{weekdayShort(day)}</span>
              <span className="text-base leading-5 font-semibold">{dayNumber(day)}</span>
              {/* Today has a dot under its date. Every day keeps the dot's room, so the whole row lines up. */}
              <span
                className={clsx("size-1 rounded-full", day === today ? (day === date ? "bg-brand-ink" : "bg-brand") : "bg-transparent")}
                aria-hidden
              />
            </button>
          ))}
        </div>
        <IconButton label="Next week" onClick={() => onChange(addDays(date, DAYS_SHOWN))}>
          <ChevronRight className="size-4" />
        </IconButton>
      </div>
      <div className="order-first xl:order-none">
        <DateButton value={date} min={today} onChange={onChange} label={`Pick a date. Showing ${weekLabel}`} size="sm" icon={<CalendarDays className="size-4" />}>
          <span className="tabular-nums">{weekLabel}</span>
        </DateButton>
      </div>
    </div>
  );
}

const DURATIONS = [1, 2, 3, 4, 5, 6, 8, 10, 12, 16];
const WINDOWS: { id: string; label: string; from?: number; to?: number }[] = [
  { id: "any", label: "Any time" },
  { id: "morning", label: "08:00–12:00", from: 16, to: 24 },
  { id: "afternoon", label: "12:00–18:00", from: 24, to: 36 },
  { id: "evening", label: "18:00–23:00", from: 36, to: 46 },
  { id: "custom", label: "Custom range" },
];

/** Search params that describe a saved view; the date is left out on purpose. */
const VIEW_KEYS = ["building", "level", "type", "capacity", "equipment", "q", "dur", "from", "to", "fav", "sort"];
interface SavedView {
  name: string;
  params: Params;
}
const NO_VIEWS: SavedView[] = [];

export function FilterBar({
  params,
  setParams,
  filters,
  listsCurrent = true,
  searchRef,
  hideTime,
  trailing,
}: {
  params: Params;
  setParams: SetParams;
  filters?: Filters;
  /** False while `filters` are still the lists of the buildings chosen before. */
  listsCurrent?: boolean;
  searchRef: React.RefObject<HTMLInputElement | null>;
  /** True where the page has its own duration and time controls, so they are not repeated here. */
  hideTime?: boolean;
  /** Controls for the page's own view, placed after the filter chips on wider screens. */
  trailing?: React.ReactNode;
}) {
  const [views, setViews] = useStored<SavedView[]>("fbs.views", NO_VIEWS);
  const [saving, setSaving] = useState(false);
  const [viewName, setViewName] = useState("");
  const mobile = useMediaQuery("(max-width: 639px)");
  const extra = ["level", "capacity", "equipment", "sort", ...(mobile ? ["q", ...(hideTime ? [] : ["from"])] : [])].filter((k) => params[k]).length;
  const [more, setMore] = useState(false);

  const from = params["from"] ? Number(params["from"]) : undefined;
  const to = params["to"] ? Number(params["to"]) : undefined;
  const preset = WINDOWS.find((w) => w.from === from && w.to === to && w.id !== "custom");
  const [custom, setCustom] = useState(false);
  const windowId = custom || (!preset && from !== undefined) ? "custom" : (preset?.id ?? "any");
  const times = Array.from({ length: 49 }, (_, i) => i).filter((i) => i >= 12);

  const options = (list: { id: string; name: string }[] | undefined) => (list ?? []).map((o) => ({ value: o.id, label: o.name }));
  // Several facility types and buildings can be chosen; each is kept in the URL as IDs separated by commas.
  const types = idList(params["type"]);
  const buildings = idList(params["building"]);
  // Choices are kept in the menu's order, so one set of choices is always the same filter (and saved view).
  const inOrder = (ids: string[], list: { id: string }[] | undefined) => {
    const at = new Map(list?.map((o, i) => [o.id, i]));
    return idText([...ids].sort((a, b) => (at.get(a) ?? Infinity) - (at.get(b) ?? Infinity) || a.localeCompare(b)));
  };
  const setTypes = (ids: string[]) => setParams({ type: inOrder(ids, filters?.facilityTypes) });
  // A level belongs to one building, so it is cleared whenever the buildings change.
  const setBuildings = (ids: string[]) => setParams({ building: inOrder(ids, filters?.buildings), level: undefined });
  // A choice the current lists do not have (a type the one chosen building lacks, or one from an old link)
  // could not be seen or unticked in the menu, so it is dropped. So is a level once several buildings are chosen.
  const typeParam = params["type"];
  const buildingParam = params["building"];
  const levelParam = params["level"];
  useEffect(() => {
    if (!filters || !listsCurrent) return;
    const patch: Record<string, string | undefined> = {};
    const known = (list: { id: string }[]) => new Set(list.map((o) => o.id));
    const typeIds = idList(typeParam);
    const types = known(filters.facilityTypes);
    if (typeIds.some((id) => !types.has(id))) patch["type"] = idText(typeIds.filter((id) => types.has(id)));
    const buildingIds = idList(buildingParam);
    const buildings = known(filters.buildings);
    if (buildingIds.some((id) => !buildings.has(id))) patch["building"] = idText(buildingIds.filter((id) => buildings.has(id)));
    if (levelParam && buildingIds.length > 1) patch["level"] = undefined;
    if (Object.keys(patch).length > 0) setParams(patch, true);
  }, [filters, listsCurrent, typeParam, buildingParam, levelParam, setParams]);
  const current = Object.fromEntries(VIEW_KEYS.filter((k) => params[k]).map((k) => [k, params[k]!]));
  const applyView = (view: SavedView) => {
    setCustom(false);
    setParams(Object.fromEntries(VIEW_KEYS.map((k) => [k, view.params[k]])), false);
  };
  const sameView = (view: SavedView) => VIEW_KEYS.every((k) => (view.params[k] ?? "") === (params[k] ?? ""));

  // On a phone the main filters are one row of pills that scrolls sideways; the rest live under the first pill.
  const timeControls = (
        <div className="col-span-2 grid grid-cols-2 items-end gap-2 xl:flex">
          <Select
            label="Duration"
            className="xl:w-40"
            value={params["dur"] ?? "any"}
            onChange={(dur) => setParams({ dur: dur === "any" ? undefined : dur })}
            options={[{ value: "any", label: "Any duration" }, ...DURATIONS.map((d) => ({ value: String(d), label: durationLabel(d) }))]}
          />
          <Select
            label="Time of day"
            className="xl:w-48"
            value={windowId}
            onChange={(id) => {
              const picked = WINDOWS.find((w) => w.id === id)!;
              setCustom(picked.id === "custom");
              if (picked.id === "custom") setParams({ from: String(from ?? 18), to: String(to ?? 36) });
              else setParams({ from: picked.from?.toString(), to: picked.to?.toString() });
            }}
            options={WINDOWS.map((w) => ({ value: w.id, label: w.label }))}
          />
          {windowId === "custom" && (
            <div className="col-span-2 grid grid-cols-2 gap-2">
              <Select
                label="From"
                className="xl:w-24"
                value={String(from ?? 18)}
                onChange={(v) => setParams({ from: v, to: String(Math.max(Number(v) + 1, to ?? 48)) })}
                options={times.slice(0, -1).map((i) => ({ value: String(i), label: indexToTime(i) }))}
              />
              <Select
                label="To"
                className="xl:w-24"
                value={String(to ?? 36)}
                onChange={(v) => setParams({ to: v })}
                options={times.filter((i) => i > (from ?? 0)).map((i) => ({ value: String(i), label: i === 48 ? "24:00" : indexToTime(i) }))}
              />
            </div>
          )}
        </div>
  );
  const roomSearch = (
        <SearchField
          id="room-filter"
          ref={searchRef}
          label="Room name"
          className="col-span-2 xl:w-44"
          value={params["q"] ?? ""}
          onChange={(q) => setParams({ q })}
          placeholder="Search rooms"
        />
  );

  const favChip = (
    <Chip on={params["fav"] === "1"} onClick={() => setParams({ fav: params["fav"] === "1" ? undefined : "1" })} title="Show only your starred rooms">
      <Star className="size-3.5" /> Favourites
    </Chip>
  );

  return (
    <div data-tour="filters" className="flex flex-col gap-2">
      {mobile ? (
        <div className="scroll-none -mx-3 flex items-center gap-1.5 overflow-x-auto px-3 py-0.5">
          <Chip on={extra > 0} aria-pressed={undefined} aria-haspopup="dialog" aria-label={extra > 0 ? `More filters, ${extra} in use` : "More filters"} onClick={() => setMore(true)}>
            <SlidersHorizontal className="size-3.5" />
            {extra > 0 && extra}
          </Chip>
          <ChipMultiSelect
            label="Facility type"
            values={types}
            onChange={setTypes}
            disabled={!filters}
            options={[{ value: "", label: "All types" }, ...options(filters?.facilityTypes)]}
          />
          <ChipMultiSelect
            label="Building"
            values={buildings}
            onChange={setBuildings}
            disabled={!filters}
            options={[{ value: "", label: "All buildings" }, ...options(filters?.buildings)]}
          />
          {!hideTime && (
            <ChipSelect
              label="Duration"
              value={params["dur"] ?? "any"}
              onChange={(v) => setParams({ dur: v === "any" ? undefined : v })}
              options={[{ value: "any", label: "Any duration" }, ...DURATIONS.map((d) => ({ value: String(d), label: durationLabel(d) }))]}
            />
          )}
          {favChip}
        </div>
      ) : (
      <div className="grid grid-cols-2 items-end gap-x-2 gap-y-2 md:grid-cols-4 xl:flex xl:flex-wrap [&_div:has(>label)]:gap-1 [&_label]:leading-tight">
        <MultiSelect
          label="Facility type"
          className="xl:w-44"
          values={types}
          onChange={setTypes}
          disabled={!filters}
          options={[{ value: "", label: "All types" }, ...options(filters?.facilityTypes)]}
        />
        <MultiSelect
          label="Building"
          className="xl:w-44"
          values={buildings}
          onChange={setBuildings}
          disabled={!filters}
          options={[{ value: "", label: "All buildings" }, ...options(filters?.buildings)]}
        />
        {!hideTime && timeControls}
        {roomSearch}
        {/* The toggles take the fields' height and corners, so the whole row shares one top and bottom edge. */}
        <div className="col-span-2 flex flex-wrap items-center gap-2 [&>button]:min-h-(--control-height-md) [&>button]:rounded-(--radius-control) [&>button]:px-3.5">
          {favChip}
          <Chip on={extra > 0} aria-pressed={undefined} aria-haspopup="dialog" onClick={() => setMore(true)}>
            <SlidersHorizontal className="size-3.5" /> More{extra > 0 ? ` (${extra})` : ""}
          </Chip>
          {trailing}
        </div>
      </div>
      )}

      {more && (
        <Dialog
          title="More filters"
          onClose={() => setMore(false)}
          footer={
            <>
              {Object.keys(current).length > 0 && (
                <Button variant="ghost" onClick={() => {
                  setCustom(false);
                  setParams(Object.fromEntries(VIEW_KEYS.map((k) => [k, undefined])), false);
                }}>
                  Clear filters
                </Button>
              )}
              <Button variant="ghost" icon={<Bookmark className="size-4" />} onClick={() => { setMore(false); setSaving(true); }}>
                Save view
              </Button>
              <Button variant="primary" onClick={() => setMore(false)}>Done</Button>
            </>
          }
        >
          {/* Top-aligned, so a field with a hint under it does not stretch the one beside it. */}
          <div className="grid grid-cols-2 items-start gap-3">
            {mobile && !hideTime && timeControls}
            {mobile && roomSearch}
            <Select
              label="Level"
              value={params["level"] ?? ""}
              onChange={(v) => setParams({ level: v })}
              disabled={!filters || buildings.length > 1}
              hint={buildings.length > 1 ? "Choose one building to pick a level." : undefined}
              options={[{ value: "", label: "Any level" }, ...options(filters?.levels)]}
            />
            <Select
              label="Capacity"
              value={params["capacity"] ?? ""}
              onChange={(v) => setParams({ capacity: v })}
              disabled={!filters}
              options={[{ value: "", label: "Any size" }, ...options(filters?.capacities)]}
            />
            <Select
              label="Equipment"
              value={params["equipment"] ?? ""}
              onChange={(v) => setParams({ equipment: v })}
              disabled={!filters}
              options={[{ value: "", label: "Any equipment" }, ...options(filters?.equipment)]}
            />
            <Select
              label="Sort by"
              value={params["sort"] ?? ""}
              onChange={(v) => setParams({ sort: v })}
              options={[
                { value: "", label: "FBS order" },
                { value: "soonest", label: "Soonest free" },
                { value: "most", label: "Most free time" },
              ]}
            />
          </div>
        </Dialog>
      )}

      {views.length > 0 && (
        <div className="scroll-none flex items-center gap-1.5 overflow-x-auto" role="group" aria-label="Saved views">
          <span className="shrink-0 text-xs font-medium text-ink-3">Saved views</span>
          {views.map((view) => (
            <span key={view.name} className={clsx("flex h-7 shrink-0 items-center rounded-full border text-[13px]", sameView(view) ? "border-brand bg-brand-soft text-brand" : "border-line-strong text-ink-2")}>
              <button type="button" className="h-full rounded-l-full pr-1.5 pl-3 font-medium hover:underline" onClick={() => applyView(view)}>
                {view.name}
              </button>
              <button
                type="button"
                aria-label={`Delete saved view ${view.name}`}
                className="flex h-full items-center rounded-r-full pr-2 pl-1 opacity-60 hover:opacity-100"
                onClick={() => setViews((all) => all.filter((v) => v.name !== view.name))}
              >
                <X className="size-3.5" />
              </button>
            </span>
          ))}
        </div>
      )}

      {saving && (
        <Dialog
          title="Save this view"
          onClose={() => setSaving(false)}
          footer={
            <>
              <Button onClick={() => setSaving(false)}>Cancel</Button>
              <Button
                variant="primary"
                disabled={!viewName.trim()}
                onClick={() => {
                  const name = viewName.trim();
                  setViews((all) => [...all.filter((v) => v.name !== name), { name, params: current }]);
                  setViewName("");
                  setSaving(false);
                }}
              >
                Save view
              </Button>
            </>
          }
        >
          <p className="mb-3 text-ink-2">Keeps the filters you have now (not the date) so you can come back to them in one click.</p>
          <Input label="Name" data-autofocus value={viewName} onChange={(e) => setViewName(e.target.value)} placeholder="e.g. Library rooms, evenings" />
        </Dialog>
      )}
    </div>
  );
}
