import { useQuery } from "@tanstack/react-query";
import clsx from "clsx";
import { Building2, DoorOpen, Info, Users } from "lucide-react";
import { api, keys } from "../../lib/api";
import { useNow } from "../../lib/hooks";
import { Button, Notice } from "../../ui/kit";
import { readCharges, readHours, weekdayOf } from "./hours";

const HEADING = "mb-1.5 text-xs font-semibold text-ink-2";

/** One set of opening hours, a line for each run of days. The line for today's weekday is bold and says "Today". */
function Hours({ lines, today }: { lines: string[]; today: number }) {
  return (
    <dl className="grid grid-cols-[7.5rem_1fr] gap-x-3 gap-y-1">
      {lines.map(readHours).map((row, i) => {
        const now = row.covers.includes(today);
        return (
          <div key={i} className={clsx("contents", now && "font-semibold")}>
            <dt className={clsx("flex items-center gap-1.5", !now && "text-ink-2")}>
              {row.days}
              {now && <span className="rounded bg-brand-soft px-1.5 text-[11px] leading-5 text-brand">Today</span>}
            </dt>
            <dd className={clsx(!row.days && "col-span-2")}>{row.time}</dd>
          </div>
        );
      })}
    </dl>
  );
}

/**
 * What FBS says about one room: how many it holds, when it opens and what it costs. `placed` leaves out the
 * building and the facility type, for a page that already shows where the room is and what kind it is.
 */
export function RoomFacts({ roomId, placed }: { roomId: string; placed?: boolean }) {
  const details = useQuery({
    queryKey: keys.roomDetails(roomId),
    queryFn: ({ signal }) => api.roomDetails(roomId, signal),
    staleTime: Infinity,
    retry: false,
  });
  const today = weekdayOf(useNow().today);
  const d = details.data;
  if (details.isPending) return <div className="skeleton h-24" aria-label="Loading room details" />;
  if (details.isError) return (
    <Notice tone="danger" action={<Button size="sm" onClick={() => void details.refetch()}>Try again</Button>}>
      Could not load the room details. {details.error.message}
    </Notice>
  );
  if (!d) return null;

  // FBS gives one set of hours for term time and one for the rest of the year. They are often the same.
  const sameAllYear = d.non_term_hours.length === 0 || d.non_term_hours.join("|") === d.term_hours.join("|");
  const charges = readCharges(d.charges);
  // FBS's description is a short note, often about equipment ("USB connection VC room"), so it sits with the other facts.
  const summary = [
    d.capacity && { icon: <Users className="size-4" />, label: "Capacity", text: `${d.capacity} people` },
    !placed && d.building && { icon: <Building2 className="size-4" />, label: "Building", text: d.building },
    !placed && d.type && { icon: <DoorOpen className="size-4" />, label: "Facility type", text: d.type },
    d.description && { icon: <Info className="size-4" />, label: "About this room", text: d.description },
  ].filter((item) => item !== "" && item !== false);

  return (
    <div className="flex flex-col gap-4">
      {summary.length > 0 && (
        <ul className="flex flex-wrap gap-x-5 gap-y-1.5">
          {summary.map((item) => (
            <li key={item.label} className="flex min-w-0 items-start gap-1.5">
              <span className="mt-0.5 shrink-0 text-ink-3">{item.icon}</span>
              <span className="sr-only">{item.label}: </span>
              {item.text}
            </li>
          ))}
        </ul>
      )}
      <div className="grid grid-cols-[repeat(auto-fit,minmax(13rem,1fr))] gap-x-8 gap-y-4">
        <section aria-label="Opening hours">
          <h4 className={HEADING}>{sameAllYear ? "Opening hours" : "Opening hours in term"}</h4>
          {d.term_hours.length ? <Hours lines={d.term_hours} today={today} /> : <p className="text-ink-2">Not listed</p>}
          {!sameAllYear && (
            <>
              <h4 className={clsx(HEADING, "mt-3")}>Outside term</h4>
              <Hours lines={d.non_term_hours} today={today} />
            </>
          )}
        </section>
        <section aria-label="Charges">
          <h4 className={HEADING}>{charges.unit ? `Charges ${charges.unit}` : "Charges"}</h4>
          {charges.rows.length ? (
            // FBS lists each charge as an item and its price; the item is what says which price applies.
            <dl className="grid grid-cols-[1fr_auto] gap-x-4 gap-y-1">
              {charges.rows.map((row, i) => (
                <div key={i} className="contents">
                  <dt className="text-ink-2">{row.item}</dt>
                  <dd className="text-right whitespace-nowrap">{row.price}</dd>
                </div>
              ))}
            </dl>
          ) : (
            <p className="text-ink-2">Not listed</p>
          )}
        </section>
      </div>
    </div>
  );
}
