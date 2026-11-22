import { ArrowRight, Star } from "lucide-react";
import { useMemo, useState } from "react";
import type { Option } from "../../lib/api";
import { navigate } from "../../lib/route";
import { useFavourites } from "../../lib/store";
import { Button, Dialog } from "../../ui/kit";
import { FloorMap } from "../map/FloorMap";
import { locate } from "../map/floors";
import { RoomFacts } from "./RoomFacts";
import { type WeekPick, WeekView } from "./WeekView";

/** Everything about one room: what it is, where it is, when it opens, what it costs, and its week ahead to book from. */
export function RoomDialog({ room, from, onPick, onClose }: { room: Option; from: string; onPick: (pick: WeekPick) => void; onClose: () => void }) {
  const [showWeek, setShowWeek] = useState(false);
  const { isFavourite, toggle } = useFavourites();
  const starred = isFavourite(room.id);
  const place = useMemo(() => locate(room.name), [room.name]);

  return (
    <Dialog
      title={room.name}
      wide
      onClose={onClose}
      footer={
        <>
          <Button icon={<Star className="size-4" fill={starred ? "currentColor" : "none"} />} onClick={() => toggle(room)} aria-pressed={starred}>
            {starred ? "Remove from favourites" : "Add to favourites"}
          </Button>
          <Button variant="primary" onClick={onClose}>
            Done
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-5">
        <RoomFacts roomId={room.id} />
        {place && (
          // The whole card opens the Map page on this room; the small plan is only there to recognise the floor by.
          <button
            type="button"
            onClick={() => navigate({ page: "map", params: { floor: place.floor.id, room: place.space.id } })}
            className="group flex w-full items-center gap-4 rounded-control border border-line p-2 pr-4 text-left hover:border-line-strong hover:bg-surface-2 active:bg-surface-2"
          >
            <span className="flex h-24 w-36 shrink-0 items-center justify-center rounded-md bg-surface sm:w-44">
              <FloorMap floor={place.floor} selected={place.space.id} className="h-full w-full" />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block font-semibold">Where it is</span>
              <span className="block text-ink-2">{place.floor.title}</span>
            </span>
            <span className="hidden shrink-0 items-center gap-1 text-[13px] font-medium text-brand sm:flex">
              Open the map
              <ArrowRight className="size-3.5 transition-transform group-hover:translate-x-0.5" aria-hidden />
            </span>
            <ArrowRight className="size-4 shrink-0 text-brand sm:hidden" aria-label="Open the map" />
          </button>
        )}
        <section aria-label="Week ahead" className="border-t border-line pt-4">
          {showWeek ? (
            <>
              <h3 className="mb-2 font-semibold">Week ahead</h3>
              <WeekView room={room} from={from} onPick={onPick} />
            </>
          ) : (
            <Button size="sm" onClick={() => setShowWeek(true)}>Show week ahead</Button>
          )}
        </section>
      </div>
    </Dialog>
  );
}
