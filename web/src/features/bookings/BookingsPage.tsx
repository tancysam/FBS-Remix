import { useQuery } from "@tanstack/react-query";
import { CalendarOff, DoorOpen, RefreshCw, X } from "lucide-react";
import { useMemo, useState } from "react";
import { api, keys, type MyBooking } from "../../lib/api";
import { useDebounced, useNow, useRefreshAfterChange } from "../../lib/hooks";
import { goTo, useParams } from "../../lib/route";
import { dayMonth, friendlyDate, timeToIndex, weekdayShort } from "../../lib/time";
import { Button, EmptyState, SearchField, useToast } from "../../ui/kit";
import { BookingCard } from "./BookingCard";
import { CancelDialog, EditDialog } from "./dialogs";
import { isCancelled, str, type Rec } from "./shapes";

type DialogState = { kind: "cancel"; ids: string[] } | { kind: "edit"; booking: MyBooking } | null;

const byStart = (a: MyBooking, b: MyBooking) => `${a.date}${a.start}`.localeCompare(`${b.date}${b.start}`);

/** Splits bookings into upcoming / past / cancelled, upcoming grouped by day. */
function group(bookings: MyBooking[], today: string, nowIndex: number) {
  const upcoming = new Map<string, MyBooking[]>();
  const past: MyBooking[] = [];
  const cancelled: MyBooking[] = [];
  for (const b of [...bookings].sort(byStart)) {
    if (isCancelled(b)) {
      cancelled.push(b);
      continue;
    }
    const over = b.date < today || (b.date === today && timeToIndex(b.end) <= nowIndex);
    if (over) {
      past.push(b);
      continue;
    }
    const day = upcoming.get(b.date) ?? [];
    day.push(b);
    upcoming.set(b.date, day);
  }
  return { upcoming, past, cancelled };
}

function DayGroup({ date, today, children, count }: { date: string; today: string; children: React.ReactNode; count: number }) {
  return (
    <section aria-label={`${friendlyDate(date, today)}, ${count} booking${count === 1 ? "" : "s"}`} className="flex flex-col gap-2">
      <h3 className="flex items-baseline gap-2 px-1 pt-2 text-[13px] font-semibold text-ink-2">
        <span>{friendlyDate(date, today)}</span>
        {["Today", "Tomorrow", "Yesterday"].includes(friendlyDate(date, today)) && (
          <span className="font-normal text-ink-3">{weekdayShort(date)} {dayMonth(date)}</span>
        )}
        <span className="font-normal text-ink-3">· {count}</span>
      </h3>
      {children}
    </section>
  );
}

function Skeletons() {
  return (
    <div className="flex flex-col gap-3" aria-label="Loading bookings">
      {[72, 88, 64].map((h, i) => (
        <div key={i} className="skeleton rounded-panel" style={{ height: h }} aria-hidden />
      ))}
    </div>
  );
}

export function BookingsPage() {
  const [params, setParams] = useParams();
  const q = params["q"] ?? "";
  const search = useDebounced(q, 250);
  const now = useNow();
  const toast = useToast();
  const refresh = useRefreshAfterChange();

  const bookings = useQuery({
    queryKey: keys.bookings(search),
    queryFn: () => api.bookings(search),
    placeholderData: (prev) => prev,
  });

  const [dialog, setDialog] = useState<DialogState>(null);
  const [selected, setSelected] = useState<ReadonlySet<string>>(new Set());

  const list = bookings.data?.bookings ?? [];
  const { upcoming, past, cancelled } = useMemo(() => group(list, now.today, now.nowIndex), [list, now.today, now.nowIndex]);

  // Earlier and cancelled bookings, grouped by day (newest first) so each card
  // sits under a date — the cards themselves only show times.
  const earlierByDay = useMemo(() => {
    const m = new Map<string, MyBooking[]>();
    for (const b of [...past, ...cancelled].sort((a, z) => byStart(z, a))) {
      const day = m.get(b.date) ?? [];
      day.push(b);
      m.set(b.date, day);
    }
    return m;
  }, [past, cancelled]);
  // Someone else's booking you co-booked is theirs to change: FBS's own list hides Edit and Cancel for it too.
  const selectable = useMemo(
    () => new Set([...upcoming.values()].flat().filter((b) => !b.co_booker).map((b) => b.booking_id)),
    [upcoming],
  );
  const upcomingIds = useMemo(() => new Set([...upcoming.values()].flat().map((b) => b.booking_id)), [upcoming]);
  const chosen = [...selected].filter((id) => selectable.has(id));

  const toggle = (id: string, on: boolean) =>
    setSelected((prev) => {
      const next = new Set(prev);
      if (on) next.add(id);
      else next.delete(id);
      return next;
    });

  /** After a confirm reply: refresh everything and say plainly whether FBS said yes. */
  const finish = (reply: Rec, okStatuses: string[], toastText: string, action?: { label: string; run: () => void }) => {
    refresh();
    const status = str(reply["status"]);
    if (okStatuses.includes(status)) toast({ tone: "ok", text: toastText, ...(action && { action }) });
    else if (status === "rejected") toast({ tone: "danger", text: str(reply["message"]) || "FBS refused the change." });
    else toast({ tone: "danger", text: "FBS did not confirm the change. Check My bookings." });
    setDialog(null);
    setSelected(new Set());
  };

  const cardProps = (b: MyBooking) => ({
    booking: b,
    selectable: selectable.has(b.booking_id),
    loadCoBookers: selectable.has(b.booking_id),
    selectLocked: b.co_booker && upcomingIds.has(b.booking_id),
    selected: selected.has(b.booking_id),
    onSelect: toggle,
    ...(!b.co_booker && {
      onCancel: (x: MyBooking) => setDialog({ kind: "cancel", ids: [x.booking_id] }),
      onEdit: (x: MyBooking) => setDialog({ kind: "edit", booking: x }),
    }),
  });

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-4 px-4 py-5 sm:px-6">
      <div className="grid grid-cols-[1fr_auto] items-center gap-3 sm:flex">
        <h2 className="text-lg font-semibold">My bookings</h2>
        <SearchField
          className="col-span-2 row-start-2 sm:flex-1"
          label="Search my bookings by room, purpose or reference"
          hideLabel
          placeholder="Search bookings"
          value={q}
          onChange={(text) => setParams({ q: text })}
        />
        <Button
          variant="secondary"
          size="md"
          icon={<RefreshCw className="size-4" />}
          busy={bookings.isFetching}
          onClick={() => void bookings.refetch()}
          aria-label="Refresh bookings"
        >
          <span className="hidden sm:inline">Refresh</span>
        </Button>
      </div>

      {bookings.isPending && <Skeletons />}

      {bookings.isError && (
        <EmptyState
          icon={<CalendarOff className="size-6" />}
          title="Could not load your bookings"
          action={
            <Button icon={<RefreshCw className="size-4" />} busy={bookings.isFetching} onClick={() => void bookings.refetch()}>
              Try again
            </Button>
          }
        >
          {bookings.error.message}
        </EmptyState>
      )}

      {bookings.isSuccess && list.length === 0 && (
        <EmptyState
          icon={<DoorOpen className="size-6" />}
          title={search ? `Nothing matches "${search}"` : "No bookings yet"}
          action={
            search ? (
              <Button onClick={() => setParams({ q: undefined })}>Clear search</Button>
            ) : (
              <Button variant="primary" onClick={() => goTo("find")}>
                Find a room
              </Button>
            )
          }
        >
          {search ? "Try a different room, purpose or reference." : "When you book a facility it shows up here."}
        </EmptyState>
      )}

      {bookings.isSuccess && list.length > 0 && (
        <>
          {[...upcoming.entries()].map(([date, day]) => (
            <DayGroup key={date} date={date} today={now.today} count={day.length}>
              {day.map((b) => (
                <BookingCard key={b.booking_id} {...cardProps(b)} />
              ))}
            </DayGroup>
          ))}
          {upcoming.size === 0 && (
            <EmptyState title="Nothing coming up">Past and cancelled bookings are below.</EmptyState>
          )}

          {(past.length > 0 || cancelled.length > 0) && (
            <details className="group rounded-panel border border-line bg-surface">
              <summary className="flex cursor-pointer items-center gap-2 rounded-panel px-4 py-3 font-medium text-ink-2 select-none">
                Earlier and cancelled
                <span className="text-ink-3">
                  {[past.length > 0 && `${past.length} past`, cancelled.length > 0 && `${cancelled.length} cancelled`].filter(Boolean).join(" · ")}
                </span>
              </summary>
              <div className="flex flex-col gap-3 px-4 pb-4">
                {[...earlierByDay.entries()].map(([date, items]) => (
                  <div key={date} className="flex flex-col gap-2">
                    <p className="px-1 text-[13px] font-semibold text-ink-2">
                      {friendlyDate(date, now.today)}{" "}
                      <span className="font-normal text-ink-3">
                        {weekdayShort(date)} {dayMonth(date)}
                      </span>
                    </p>
                    {items.map((b) => (
                      <BookingCard key={b.booking_id} booking={b} />
                    ))}
                  </div>
                ))}
              </div>
            </details>
          )}
        </>
      )}

      {chosen.length > 0 && (
        <div className="rise sticky bottom-4 z-10 mx-auto flex w-full max-w-md items-center gap-3 rounded-panel border border-line bg-surface px-4 py-3 shadow-pop">
          <span className="flex-1 font-medium">{chosen.length} selected</span>
          <Button size="sm" onClick={() => setSelected(new Set())} icon={<X className="size-3.5" />}>
            Clear
          </Button>
          <Button size="sm" variant="danger" onClick={() => setDialog({ kind: "cancel", ids: chosen })}>
            Cancel selected
          </Button>
        </div>
      )}

      {dialog?.kind === "cancel" && (
        <CancelDialog ids={dialog.ids} bookings={list} today={now.today} onClose={() => setDialog(null)} onDone={finish} />
      )}
      {dialog?.kind === "edit" && <EditDialog booking={dialog.booking} today={now.today} onClose={() => setDialog(null)} onDone={finish} />}
    </div>
  );
}
