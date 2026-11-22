import { useQueries, useQueryClient } from "@tanstack/react-query";
import { DoorOpen, RefreshCw, Star, X } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef } from "react";
import { api, keys, type Option, type RoomQuery } from "../../lib/api";
import { useNow } from "../../lib/hooks";
import { byKeyboard } from "../../lib/input";
import { goTo, useParams } from "../../lib/route";
import { useFavourites } from "../../lib/store";
import { Button, Chip, IconButton, Notice, Segmented, Select, Spinner } from "../../ui/kit";
import { LIST_STALE_MS, useFilterLists } from "../board/Filters";
import { RoomFacts } from "../board/RoomFacts";
import { WeekView } from "../board/WeekView";
import { type Floor, FLOORS, KINDS, locate, ROOM_KINDS, type RoomKind, type Space, spaceName, unlisted } from "./floors";
import { Plan } from "./Plan";

type Lookup = "loading" | "ready" | "failed";

/**
 * The FBS room behind each room drawn on a floor. FBS lists rooms by facility type, so this reads the list of
 * every type the floor has (the same lists the board keeps for a day) and places each room by its name.
 * One kind of room can be more than one FBS type: the library's level 5 project rooms have a type of their own.
 */
function useFloorRooms(floor: Floor, today: string) {
  const client = useQueryClient();
  const filters = useFilterLists(undefined);
  const kinds = useMemo(() => [...new Set(floor.spaces.flatMap((s) => (s.kind === "other" ? [] : [s.kind])))], [floor]);
  /** The floor's kinds of room that FBS has a facility type for. */
  const listed = kinds.flatMap((kind) => (filters.data?.facilityTypes ?? []).filter((t) => t.id && KINDS[kind].fbsType.test(t.name)).map((type) => ({ kind, type })));
  const combine = useCallback(
    (results: { data?: { rooms: Option[] }; isError: boolean; error: Error | null }[]) => {
      const rooms = new Map<string, Option>();
      for (const r of results) {
        for (const room of r.data?.rooms ?? []) {
          const place = locate(room.name);
          if (place?.floor === floor) rooms.set(place.space.id, room);
        }
      }
      return { rooms, states: results.map((r): Lookup => (r.data ? "ready" : r.isError ? "failed" : "loading")), error: results.find((r) => r.error)?.error?.message };
    },
    [floor],
  );
  const lists = useQueries({
    queries: listed.map(({ type }) => {
      const query: RoomQuery = { date: today, type: type.id };
      return {
        queryKey: keys.rooms(query),
        queryFn: () => api.rooms(query, { priority: api.remembered.rooms(query) ? "idle" : "visible" }),
        staleTime: LIST_STALE_MS,
        initialData: () => {
          const hit = api.remembered.rooms(query);
          return hit && { rooms: hit.rooms };
        },
        initialDataUpdatedAt: () => api.remembered.rooms(query)?.at,
      };
    }),
    combine,
  });
  /** Whether FBS has answered for this kind of room. A type FBS does not have counts as answered, with nothing in it. */
  const stateOf = (kind: RoomKind): Lookup => {
    if (!filters.data) return filters.isError ? "failed" : "loading";
    const states = listed.flatMap((l, i) => (l.kind === kind ? [lists.states[i] ?? "loading"] : []));
    return states.includes("loading") ? "loading" : states.includes("failed") ? "failed" : "ready";
  };
  const retry = () => {
    void filters.refetch();
    void client.refetchQueries({ queryKey: ["rooms"], type: "active" });
  };
  const gone = unlisted(floor, new Set(lists.rooms.keys()), (kind) => listed.some((l) => l.kind === kind) && stateOf(kind) === "ready");
  return { rooms: lists.rooms, gone: gone.join(" "), stateOf, error: filters.error?.message ?? lists.error, retry };
}

function RoomPanel({ floor, space, room, state, error, today, reveal, onRetry, onClose }: {
  floor: Floor;
  space: Space & { kind: RoomKind };
  room?: Option;
  state: Lookup;
  error?: string;
  today: string;
  /** The room was just chosen, so the panel is brought into view where it sits under the plan. */
  reveal: boolean;
  onRetry: () => void;
  onClose: () => void;
}) {
  const { isFavourite, toggle } = useFavourites();
  const starred = room ? isFavourite(room.id) : false;
  const panel = useRef<HTMLElement>(null);
  useEffect(() => {
    if (!reveal || matchMedia("(min-width: 80rem)").matches) return;
    const still = byKeyboard() || matchMedia("(prefers-reduced-motion: reduce)").matches;
    panel.current?.scrollIntoView({ block: "start", behavior: still ? "auto" : "smooth" });
  }, [reveal]);
  return (
    <section ref={panel} aria-label="Room details" data-tour="room-details" className="rise flex scroll-mt-3 flex-col gap-4 rounded-panel border border-line bg-surface p-4">
      <div className="flex items-start gap-2">
        <div className="min-w-0 flex-1">
          <h2 className="text-base font-semibold">{room?.name ?? spaceName(floor, space)}</h2>
          <p className="text-ink-2">
            {KINDS[space.kind].label}, level {floor.level}
          </p>
        </div>
        <IconButton label="Close the room details" onClick={onClose}>
          <X className="size-4" />
        </IconButton>
      </div>
      {!room && state === "loading" && <Spinner label="Looking this room up in FBS…" />}
      {!room && state === "failed" && (
        <Notice
          tone="danger"
          title="Could not get the room list from FBS"
          action={
            <Button size="sm" icon={<RefreshCw className="size-3.5" />} onClick={onRetry}>
              Try again
            </Button>
          }
        >
          {error}
        </Notice>
      )}
      {!room && state === "ready" && (
        <Notice tone="info" title="FBS does not list this room">
          The plan is older than FBS's list, so the room may have been renamed or closed since. Its details and bookings cannot be shown.
        </Notice>
      )}
      {room && (
        <>
          <RoomFacts roomId={room.id} placed />
          <div className="flex flex-wrap gap-2">
            <Button size="sm" icon={<DoorOpen className="size-3.5" />} onClick={() => goTo("find", { focus: room.id })}>
              See it on the board
            </Button>
            <Button size="sm" icon={<Star className="size-3.5" fill={starred ? "currentColor" : "none"} />} onClick={() => toggle(room)} aria-pressed={starred}>
              {starred ? "Remove from favourites" : "Add to favourites"}
            </Button>
          </div>
          <section aria-label="Week ahead" className="border-t border-line pt-4">
            <h3 className="mb-2 font-semibold">Week ahead</h3>
            <WeekView
              room={room}
              from={today}
              onPick={(pick) => goTo("find", { date: pick.date === today ? undefined : pick.date, focus: room.id, pick: `${pick.from}-${pick.to}` })}
            />
          </section>
        </>
      )}
    </section>
  );
}

/** Where the rooms are: one floor seen from above. Choosing a room opens its details and week ahead beside the plan. */
export function MapPage() {
  const [params, setParams] = useParams();
  const { today } = useNow();
  const drawn = FLOORS.find((f) => f.id === params["floor"]) ?? FLOORS[0]!;
  const lookup = useFloorRooms(drawn, today);
  // The floor without the rooms FBS no longer lists. It stays the same object until that list changes, so the
  // model is built again only then.
  const floor = useMemo(() => {
    const gone = new Set(lookup.gone.split(" "));
    return lookup.gone ? { ...drawn, spaces: drawn.spaces.filter((s) => !gone.has(s.id)) } : drawn;
  }, [drawn, lookup.gone]);
  const bookable = useMemo(() => floor.spaces.filter((s): s is Space & { kind: RoomKind } => s.kind !== "other"), [floor]);
  const space = bookable.find((s) => s.id === params["room"]);
  /** True once a room has been chosen on this visit; a room that came with the address does not move the page. */
  const chosen = useRef(false);
  const select = useCallback(
    (id: string | undefined) => {
      chosen.current = true;
      setParams({ room: id });
    },
    [setParams],
  );

  const buildings = [...new Map(FLOORS.map((f) => [f.building, f.name])).entries()];
  // The floor's rooms by kind, then by number ("2-2" before "2-10"), for the room list and the buttons under it.
  const groups = useMemo(
    () =>
      ROOM_KINDS.map((kind) => ({
        kind,
        rooms: bookable.filter((s) => s.kind === kind).sort((a, b) => a.label.localeCompare(b.label, undefined, { numeric: true })),
      })).filter((g) => g.rooms.length > 0),
    [bookable],
  );
  const roomChoices = groups.flatMap((g) => g.rooms.map((s) => ({ value: s.id, label: `${KINDS[g.kind].short} ${s.label}` })));
  const levels = FLOORS.filter((f) => f.building === floor.building);

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-line bg-surface px-3 py-2.5 sm:px-5">
        <Select
          label="Building"
          hideLabel
          className="w-96 max-w-full"
          value={floor.building}
          options={buildings.map(([value, label]) => ({ value, label }))}
          onChange={(building) => setParams({ floor: FLOORS.find((f) => f.building === building)?.id, room: undefined })}
        />
        <Segmented
          label="Level"
          className="w-auto min-w-24"
          value={floor.id}
          options={levels.map((f) => ({ id: f.id, label: `Level ${f.level}` }))}
          onChange={(id) => setParams({ floor: id, room: undefined })}
        />
        <Select label="Room" hideLabel className="w-44" placeholder="Choose a room" value={space?.id ?? ""} options={roomChoices} onChange={(id) => select(id || undefined)} />
        {FLOORS.length === 1 && <p className="text-ink-2">Only this floor is drawn so far.</p>}
      </div>
      <div className="grid gap-4 p-3 sm:p-5 xl:grid-cols-[minmax(0,1fr)_minmax(0,34rem)] xl:items-start">
        <section aria-label="Floor plan" className="min-w-0">
          <div className="scroll-thin overflow-x-auto">
            <Plan floor={floor} selected={space?.id} onSelect={(s) => select(s.id)} className="aspect-square max-h-[calc(100dvh-13rem)] min-h-80 w-full sm:aspect-[6/5] sm:min-w-[40rem]" />
          </div>
        </section>
        <div className="flex min-w-0 flex-col gap-4">
          {space && (
            <RoomPanel
              key={space.id}
              floor={floor}
              space={space}
              room={lookup.rooms.get(space.id)}
              state={lookup.stateOf(space.kind)}
              error={lookup.error}
              today={today}
              reveal={chosen.current}
              onRetry={lookup.retry}
              onClose={() => select(undefined)}
            />
          )}
          {!space && (
            <section aria-label="Choose a room" className="rounded-panel border border-dashed border-line-strong p-4">
              <h2 className="font-semibold">Choose a room</h2>
              <p className="text-ink-2">Click a room on the plan, or pick one below, to see its details and book from its week.</p>
            </section>
          )}
          {/* The heading names the kind, so each button shows only the room's number. */}
          {groups.map(({ kind, rooms }) => (
            <section key={kind} aria-label={`${KINDS[kind].plural} on this floor`}>
              <h3 className="mb-1.5 text-xs font-semibold text-ink-2">
                {KINDS[kind].plural} <span className="font-normal text-ink-3">{rooms.length}</span>
              </h3>
              <div className="flex flex-wrap gap-1">
                {rooms.map((s) => (
                  <Chip key={s.id} on={s.id === space?.id} aria-label={spaceName(floor, s)} onClick={() => select(s.id)} className="h-7 min-w-12 justify-center px-2 text-[13px] tabular-nums">
                    {s.label}
                  </Chip>
                ))}
              </div>
            </section>
          ))}
        </div>
      </div>
    </div>
  );
}
