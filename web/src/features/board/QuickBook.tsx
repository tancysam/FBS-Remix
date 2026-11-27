import clsx from "clsx";
import { CalendarDays, ChevronRight, Search, Star } from "lucide-react";
import { type ReactNode, useMemo, useState } from "react";
import { idList, type Option } from "../../lib/api";
import { useVisit } from "../../lib/store";
import { addDays, dayNumber, diffDays, durationLabel, friendlyDate, friendlyDateInText, indexToTime, weekdayShort } from "../../lib/time";
import { Button, Chip, ChipSelect, DateButton, Notice, Segmented, Select, Spinner } from "../../ui/kit";
import { Loading } from "../../ui/Loading";
import { FilterBar, useFilterLists } from "./Filters";
import type { RowData } from "./Grid";
import { type Clock, dateOf, type Leg, type Need, needOf, shorterThatFits, startTimes, type Suggestion, suggestRooms, type Wait } from "./model";

type When = "any" | "later" | "day";

const and = new Intl.ListFormat("en-GB", { type: "conjunction" });

/** The chosen names in a list filter ("Seminar Room and Classroom"), or how many when the list has not come yet. */
function namesOf(list: Option[] | undefined, ids: string | undefined, one: string, many: string): string | undefined {
  const chosen = idList(ids);
  const names = chosen.flatMap((id) => list?.find((o) => o.id === id)?.name ?? []);
  if (names.length === chosen.length && names.length > 0) return and.format(names);
  if (chosen.length === 0) return undefined;
  return `${chosen.length} ${chosen.length === 1 ? one : many}`;
}
const WHEN: { id: When; label: string }[] = [
  { id: "any", label: "Any time" },
  { id: "later", label: "Later today" },
  { id: "day", label: "Another day" },
];
/** The lengths people book most, one tap away. The rest sit under "Other". */
const COMMON = [2, 3, 4, 6];
const COMMON_PHONE = [2, 4];
const ALL_LENGTHS = [1, 2, 3, 4, 5, 6, 8, 10, 12, 16];
/** Rooms listed before "Show all". */
const FIRST_FEW = 6;

/** "1 h 30" rather than "1 h 30 min", so five lengths fit side by side. */
const shortLength = (slots: number) => (slots < 2 ? "30 min" : `${Math.floor(slots / 2)} h${slots % 2 ? " 30" : ""}`);

function Field({ label, className, children }: { label: string; className?: string; children: ReactNode }) {
  return (
    <div className={clsx("flex min-w-0 flex-col gap-1.5", className)}>
      {/* Each control carries its own accessible name; this is the visible one. */}
      <span className="text-sm font-medium text-ink-2" aria-hidden>
        {label}
      </span>
      {children}
    </div>
  );
}

export function QuickBook({
  wide,
  date,
  clock,
  range,
  params,
  setParams,
  need,
  searchRef,
  rows,
  loading,
  wait,
  problem,
  isFavourite,
  chain,
  onPlan,
  onPick,
  onShowBoard,
  ran,
  onRun,
  draftKey,
}: {
  wide?: boolean;
  date: string;
  clock: Clock;
  /** The hours rooms are open, from the board. Start times outside it are not offered. */
  range: { first: number; last: number };
  params: Record<string, string>;
  setParams: (patch: Record<string, string | undefined>, replace?: boolean) => void;
  need: Need;
  searchRef: React.RefObject<HTMLInputElement | null>;
  /** Every room in the search, whether or not it has the time free. */
  rows: RowData[];
  loading: boolean;
  /** What to say while nothing has loaded yet. */
  wait: Wait;
  /** Shown in place of the results when the search itself cannot run. */
  problem?: ReactNode;
  isFavourite: (id: string) => boolean;
  /** Rooms back to back that cover the time when no single room does. */
  chain?: Leg[];
  onPlan: () => void;
  onPick: (pick: Suggestion) => void;
  onShowBoard: () => void;
  /** True once "Find rooms" has been pressed since the finder opened. */
  ran: boolean;
  onRun: () => void;
  /** Where to keep the unapplied options for the visit. Without one they go when the finder closes. */
  draftKey?: string;
}) {
  // The options edit a draft. Nothing is searched until "Find rooms" puts the draft into the page params.
  // With a key, the draft is kept for the visit, so going to another page and back does not lose it.
  const [edits, setEdits] = useVisit<Record<string, string | undefined>>(draftKey, {});
  const draft = useMemo(() => {
    const next = { ...params };
    for (const [k, v] of Object.entries(edits)) {
      if (v === undefined || v === "") delete next[k];
      else next[k] = v;
    }
    return next;
  }, [params, edits]);
  // A cleared option is stored as "", not undefined, so it survives being saved as JSON.
  const edit = (patch: Record<string, string | undefined>) =>
    setEdits((e) => ({ ...e, ...Object.fromEntries(Object.entries(patch).map(([k, v]) => [k, v ?? ""])) }));
  const changed = Object.fromEntries(Object.entries(edits).filter(([k, v]) => (v ?? "") !== (params[k] ?? "")));
  const dirty = Object.keys(changed).length > 0;
  const run = () => {
    if (dirty) setParams(changed, !("date" in changed));
    setEdits({});
    onRun();
  };
  /** For the buttons under the results, which are a search of their own: they apply at once. */
  const apply = (patch: Record<string, string | undefined>, replace?: boolean) => {
    setEdits((e) => Object.fromEntries(Object.entries(e).filter(([k]) => !(k in patch))));
    setParams(patch, replace);
  };
  const lists = useFilterLists(draft["building"]);
  const filters = lists.data;

  // The results describe the search that ran; the options describe the draft.
  const today = date === clock.today;
  const from = params["from"] ? need.from : undefined;
  const pickDate = dateOf(draft, clock.today);
  const pickNeed = needOf(draft);
  const pickFrom = draft["from"] ? pickNeed.from : undefined;
  const when: When = pickDate !== clock.today ? "day" : pickFrom !== undefined ? "later" : "any";

  const starts = startTimes(pickDate, clock, range, pickNeed.slots);
  const setWhen = (next: When) => {
    if (next === when) return;
    // "Later today" begins at the next whole hour that leaves room for the booking.
    const nextHour = clock.nowIndex + 2 - (clock.nowIndex % 2);
    const later = starts.find((i) => i >= nextHour) ?? starts.at(-1) ?? nextHour;
    edit({ date: next === "day" ? addDays(clock.today, 1) : undefined, from: next === "later" ? String(later) : undefined, to: undefined });
  };
  const startOptions = [
    ...(when === "day" ? [{ value: "", label: "Any time" }] : []),
    // A start that has since passed, or one set on the board, stays listed so the field never shows blank.
    ...(pickFrom !== undefined && !starts.includes(pickFrom) ? [pickFrom] : []).concat(starts).map((i) => ({ value: String(i), label: indexToTime(i) })),
  ];

  const lengths = wide ? COMMON : COMMON_PHONE;
  const duration = draft["dur"] ?? "any";
  const common = duration === "any" || lengths.includes(pickNeed.slots);

  const cellsKnown = useMemo(
    () => rows.flatMap((row) => (row.day ? [{ id: row.id, name: row.name, cells: row.day.cells, favourite: isFavourite(row.id) }] : [])),
    [rows, isFavourite],
  );
  const suggestions = useMemo(() => suggestRooms(cellsKnown, date, clock, need), [cellsKnown, date, clock, need]);
  const checked = cellsKnown.length;
  const failed = rows.filter((row) => !row.day && row.error).length;
  const done = !loading && checked + failed >= rows.length;
  // With a finish time set and nothing ending by it, openings that run past it are better than nothing.
  const late = useMemo(
    () => (done && suggestions.length === 0 && need.to < 48 ? suggestRooms(cellsKnown, date, clock, { ...need, to: 48 }) : []),
    [done, suggestions.length, cellsKnown, date, clock, need],
  );
  const shorter = useMemo(
    () => (done && suggestions.length === 0 ? shorterThatFits(cellsKnown, date, clock, need) : undefined),
    [done, suggestions.length, cellsKnown, date, clock, need],
  );

  // "Show all" applies to one search only; changing the day or the time folds the list again.
  const searchKey = `${date}|${need.slots}|${need.from}|${need.to}`;
  const [expandedFor, setExpandedFor] = useState("");
  const expanded = expandedFor === searchKey;

  const anyDuration = (params["dur"] ?? "any") === "any";
  const length = durationLabel(need.slots);
  const dayText = today ? "today" : diffDays(date, clock.today) === 1 ? "tomorrow" : `on ${friendlyDate(date, clock.today)}`;
  const whenText = [from !== undefined && `from ${indexToTime(from)}`, dayText].filter(Boolean).join(" ");
  const nextDay = friendlyDateInText(addDays(date, 1), clock.today);

  const typeNames = namesOf(filters?.facilityTypes, draft["type"], "facility type", "facility types");
  const buildingNames = namesOf(filters?.buildings, draft["building"], "building", "buildings");
  const where = draft["fav"] === "1" ? "Your favourite rooms" : `${typeNames ?? "All facility types"} in ${buildingNames ?? "all buildings"}`;

  const list = (items: Suggestion[]) => {
    const shown = expanded ? items : items.slice(0, FIRST_FEW);
    return (
      <>
        <ul className="flex flex-col gap-2">
          {shown.map((s) => {
            const extra = s.until > s.to;
            return (
              <li key={s.roomId} className="rise">
                <button
                  type="button"
                  onClick={() => onPick(s)}
                  aria-label={`${s.roomName}${s.favourite ? ", favourite" : ""}, ${indexToTime(s.from)} to ${indexToTime(s.to)}${extra ? `, free until ${indexToTime(s.until)}` : ""}`}
                  className="group flex w-full items-center gap-3 rounded-control border border-line bg-surface py-3 pr-3 pl-4 text-left transition-colors hover:border-line-strong hover:bg-surface-2 active:bg-surface-2"
                >
                  <span className="min-w-0 flex-1">
                    <span className="flex items-center gap-1.5 font-semibold">
                      <span className="truncate">{s.roomName}</span>
                      {s.favourite && <Star className="size-3.5 shrink-0 text-gold" fill="currentColor" aria-hidden />}
                    </span>
                    <span className="block text-sm text-ink-2">{extra ? `Free until ${indexToTime(s.until)}` : "Just fits"}</span>
                  </span>
                  <span className="shrink-0 font-medium tabular-nums">
                    {indexToTime(s.from)} – {indexToTime(s.to)}
                  </span>
                  <ChevronRight className="size-4 shrink-0 text-ink-3 group-hover:text-ink" aria-hidden />
                </button>
              </li>
            );
          })}
        </ul>
        {items.length > FIRST_FEW && (
          <Button variant="ghost" size="sm" className="mt-2 self-start" onClick={() => setExpandedFor(expanded ? "" : searchKey)}>
            {expanded ? "Show fewer" : `Show all ${items.length} rooms`}
          </Button>
        )}
      </>
    );
  };

  const progress = !done && checked > 0 && (
    <p className="flex items-center gap-2 text-sm text-ink-2" role="status">
      <Spinner label="Checking more rooms" />
      Checked {checked} of {rows.length} rooms…
    </p>
  );
  const unchecked = done && failed > 0 && (
    <p className="text-sm text-ink-2">
      {failed} {failed === 1 ? "room" : "rooms"} could not be checked. Refresh on the board to try again.
    </p>
  );

  let results: ReactNode;
  if (problem) {
    results = problem;
  } else if (suggestions.length > 0) {
    results = (
      <div className="flex flex-col gap-3">
        <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5">
          <h3 className="font-semibold" aria-live="polite">
            {suggestions.length} {suggestions.length === 1 ? "room has" : "rooms have"} {anyDuration ? "a free slot" : `${length} free`} {whenText}
          </h3>
          <span className="text-xs text-ink-3">Soonest first</span>
        </div>
        {progress}
        <div className="flex flex-col">{list(suggestions)}</div>
        {unchecked}
      </div>
    );
  } else if (!done && checked === 0) {
    results = <Loading title={wait.title}>{wait.detail}</Loading>;
  } else if (!done) {
    results = progress;
  } else if (rows.length === 0) {
    results = <Notice title="No rooms match these filters">Try another building or facility type.</Notice>;
  } else if (checked === 0) {
    results = <Notice tone="warn" title="The rooms could not be checked">Refresh availability on the board and try again.</Notice>;
  } else {
    const anyTime = from !== undefined && !today;
    results = (
      <div className="flex flex-col gap-3">
        <Notice
          title={late.length > 0 ? `Nothing ${length} long ends by ${indexToTime(need.to)}` : `No room has ${anyDuration ? "a free slot" : `${length} free`} ${whenText}`}
          action={
            <div className="flex flex-wrap gap-2">
              {shorter && (
                <Button size="sm" onClick={() => apply({ dur: String(shorter.slots) })}>
                  Try {durationLabel(shorter.slots)}
                </Button>
              )}
              {chain && <Button size="sm" onClick={onPlan}>Use {chain.length} rooms back to back</Button>}
              {anyTime && <Button size="sm" onClick={() => apply({ from: undefined, to: undefined })}>Any time of day</Button>}
              <Button size="sm" onClick={() => apply({ date: addDays(date, 1) }, false)}>Check {nextDay}</Button>
            </div>
          }
        >
          {late.length > 0
            ? "These rooms have the time free if you can finish later."
            : [
                shorter && `${shorter.rooms} ${shorter.rooms === 1 ? "room has" : "rooms have"} ${durationLabel(shorter.slots)}.`,
                chain && `Moving rooms partway through would cover it.`,
              ].filter(Boolean).join(" ") || (anyDuration ? "Try another day." : "Try a shorter time or another day.")}
        </Notice>
        {late.length > 0 && <div className="flex flex-col">{list(late)}</div>}
        {unchecked}
      </div>
    );
  }

  const otherDays = Array.from({ length: 6 }, (_, i) => addDays(clock.today, i + 1));
  const controls = (
    <div data-tour="quick" className="flex flex-col gap-4">
      <Field label="When">
        <Segmented label="When" value={when} options={WHEN} onChange={setWhen} />
        {when === "day" && (
          <div role="group" aria-label="Day" className="flex flex-wrap items-center gap-1.5">
            {[...otherDays, ...(otherDays.includes(pickDate) ? [] : [pickDate])].map((day) => (
              <Chip key={day} on={day === pickDate} onClick={() => edit({ date: day })} className="tabular-nums">
                {diffDays(day, clock.today) === 1 ? "Tomorrow" : `${weekdayShort(day)} ${dayNumber(day)}`}
              </Chip>
            ))}
            <DateButton
              value={pickDate}
              min={addDays(clock.today, 1)}
              onChange={(next) => edit({ date: next === clock.today ? undefined : next })}
              label="Pick a date"
              size="sm"
              className="rounded-full"
              icon={<CalendarDays className="size-3.5" />}
            >
              Pick a date
            </DateButton>
          </div>
        )}
      </Field>
      <div className={clsx("grid gap-4", when !== "any" && "sm:grid-cols-[minmax(0,12rem)_1fr]")}>
        {when !== "any" && (
          <Field label="Start from">
            <Select
              label="Start from"
              hideLabel
              hint={pickNeed.to < 48 ? `Finish by ${indexToTime(pickNeed.to)}` : undefined}
              value={pickFrom !== undefined ? String(pickFrom) : ""}
              onChange={(v) => edit({ from: v || undefined, to: undefined })}
              options={startOptions}
            />
          </Field>
        )}
        <Field label="How long">
          <div className="flex items-center gap-1.5">
            <Segmented
              label="How long"
              className="min-w-0 flex-1"
              value={common ? duration : undefined}
              options={[{ id: "any", label: "Any duration" }, ...lengths.map((slots) => ({ id: String(slots), label: shortLength(slots) }))]}
              onChange={(id) => edit({ dur: id === "any" ? undefined : id })}
            />
            <ChipSelect
              label="Other length"
              className="h-9"
              on={!common}
              value={common ? "" : String(pickNeed.slots)}
              onChange={(v) => v && edit({ dur: v })}
              options={[{ value: "", label: "Other" }, ...ALL_LENGTHS.filter((n) => !lengths.includes(n)).map((n) => ({ value: String(n), label: durationLabel(n) }))]}
            />
          </div>
        </Field>
      </div>
      {!wide && (
        <Field label="Where">
          <FilterBar params={draft} setParams={edit} filters={filters} listsCurrent={!lists.isPlaceholderData} searchRef={searchRef} hideTime />
          {lists.isError && <Notice tone="danger">Could not load the filter lists. {lists.error.message}</Notice>}
        </Field>
      )}
      <div className="flex flex-wrap items-center justify-between gap-3">
        {wide && (
          <p className="min-w-0 text-sm text-ink-2">
            Searching: <span className="text-ink">{where}</span>
          </p>
        )}
        <Button
          variant={ran && !dirty ? "secondary" : "primary"}
          size="lg"
          icon={<Search className="size-4" />}
          className={clsx(!wide && "w-full", wide && "ml-auto")}
          onClick={run}
        >
          Find rooms
        </Button>
      </div>
    </div>
  );

  // Results show only for the options that were searched; a changed option waits for the button again.
  const shown = !ran ? null : dirty ? (
    <p className="text-sm text-ink-2" role="status">
      Your choices changed. Press Find rooms to update the list.
    </p>
  ) : (
    results
  );

  if (wide) {
    return (
      <div className="flex flex-col gap-5">
        {controls}
        {shown && <div className="border-t border-line pt-4">{shown}</div>}
      </div>
    );
  }
  return (
    <div className="scroll-thin min-h-0 flex-1 overflow-y-auto">
      <div className="border-b border-line bg-surface px-3 pt-3 pb-4">{controls}</div>
      {shown && <div className="p-3">{shown}</div>}
      <div className="px-3 pb-5">
        <Button variant="ghost" onClick={onShowBoard}>Compare rooms on the board</Button>
      </div>
    </div>
  );
}
