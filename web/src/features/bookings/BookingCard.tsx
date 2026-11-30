import { useRef } from "react";
import { useQuery } from "@tanstack/react-query";
import clsx from "clsx";
import { CalendarPlus, Coins, Pencil, Repeat, UserRound, X } from "lucide-react";
import { api, keys, type MyBooking } from "../../lib/api";
import { feeText } from "../../lib/account";
import { useAccount } from "../../lib/hooks";
import { durationLabel } from "../../lib/time";
import { goToHash, hrefFor } from "../../lib/route";
import { Button, Checkbox, LockedButton, Popover, Spinner } from "../../ui/kit";
import { nameOnly } from "../booking/CoBookerPicker";
import { downloadIcs } from "./ics";
import { isCancelled, slotsOf } from "./shapes";

export function StatusChip({ status }: { status: string }) {
  const cancelled = /cancel|withdraw/i.test(status);
  const pending = /pending|approval|await/i.test(status);
  return (
    <span
      className={clsx(
        "inline-flex shrink-0 items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[12px] font-medium",
        cancelled && "bg-surface-2 text-ink-3",
        pending && "bg-pending text-pending-ink",
        !cancelled && !pending && "bg-ok-soft text-ok",
      )}
    >
      <span
        aria-hidden
        className={clsx("size-1.5 rounded-full", cancelled ? "bg-ink-3" : pending ? "bg-pending-ink" : "bg-ok")}
      />
      {status || "Confirmed"}
    </span>
  );
}

const lockedReason = (b: MyBooking) =>
  `Only ${b.booked_by || "the main booker"} can edit or cancel this booking. You are a co-booker.`;

const plural = (n: number, one: string) => `${n} ${one}${n === 1 ? "" : "s"}`;

function Face({ me }: { me?: boolean }) {
  return (
    <span
      aria-hidden
      className={clsx(
        "grid size-6 shrink-0 place-items-center rounded-full border-2 border-surface",
        me ? "bg-brand-soft text-brand" : "bg-ink/10 text-ink-2",
      )}
    >
      <UserRound className="size-3" />
    </span>
  );
}

function PersonRow({ me, name, role }: { me?: boolean; name: string; role: string }) {
  return (
    <li className="flex items-center gap-2.5">
      <Face me={me} />
      <span className={clsx("min-w-0 flex-1 break-words", me ? "text-ink-2" : "font-medium text-ink")}>{name}</span>
      <span className="shrink-0 text-[12px] text-ink-3">{role}</span>
    </li>
  );
}

/**
 * Who is on a booking, as a pill below the room name: the same pill on every card. It names who made the booking,
 * and opens a list of everyone on it with their role.
 */
function People({ booking: b, coBookers, loading, failed, onRetry }: {
  booking: MyBooking;
  coBookers: string[];
  loading: boolean;
  failed: boolean;
  onRetry: () => void;
}) {
  const booker = b.booked_by || "Someone else";
  const others = b.co_booker ? 1 : Math.min(coBookers.length, 2);
  return (
    <Popover
      openOnHover
      align="start"
      className="w-[300px] max-w-[calc(100vw-1rem)]"
      trigger={
        <button
          type="button"
          className="flex h-8 max-w-full min-w-0 self-start items-center gap-2 rounded-full border border-line-strong bg-surface py-0 pr-3 pl-1 text-[13px] text-ink-2 transition-colors hover:bg-surface-2 active:bg-line"
        >
          <span className="flex shrink-0">
            {b.co_booker ? (
              <>
                <Face />
                <span className="-ml-2">
                  <Face me />
                </span>
              </>
            ) : (
              <>
                <Face me />
                {Array.from({ length: others }, (_, i) => (
                  <span key={i} className="-ml-2">
                    <Face />
                  </span>
                ))}
              </>
            )}
          </span>
          <span className="min-w-0 truncate">
            {b.co_booker ? (
              <>
                By <span className="font-semibold text-ink">{booker}</span>
              </>
            ) : (
              <>
                <span className="font-semibold text-ink">You</span>
                {coBookers.length > 0 && ` + ${plural(coBookers.length, "co-booker")}`}
              </>
            )}
            <span className="sr-only">. Show everyone on this booking</span>
          </span>
        </button>
      }
    >
      {() => (
        <div className="flex flex-col gap-2.5 text-[13px]">
          <p className="font-medium text-ink">People on this booking</p>
          <ul className="flex flex-col gap-2">
            {b.co_booker ? (
              <>
                <PersonRow name={booker} role="Main booker" />
                <PersonRow me name="You" role="Co-booker" />
              </>
            ) : (
              <>
                <PersonRow me name="You" role="Main booker" />
                {coBookers.map((c, i) => (
                  <PersonRow key={i} name={nameOnly(c)} role="Co-booker" />
                ))}
              </>
            )}
          </ul>
          {loading && <Spinner label="Checking co-bookers…" />}
          {failed && !loading && (
            <div className="flex flex-col items-start gap-2">
              <p role="status" className="text-ink-2">Couldn’t load co-bookers. Try again.</p>
              <Button size="sm" variant="secondary" onClick={onRetry}>Retry</Button>
            </div>
          )}
          {b.co_booker && (
            <p className="text-ink-3">Only the main booker can edit or cancel it. Anyone else they added is not listed here.</p>
          )}
        </div>
      )}
    </Popover>
  );
}

interface Props {
  booking: MyBooking;
  selectable?: boolean;
  selected?: boolean;
  onSelect?: (id: string, on: boolean) => void;
  onCancel?: (b: MyBooking) => void;
  onEdit?: (b: MyBooking) => void;
  /** Ask FBS who the co-bookers are, since My Bookings rows come without them. For your own upcoming bookings. */
  loadCoBookers?: boolean;
  /** An upcoming booking someone else made: its tick box is shown switched off, like its Edit and Cancel. */
  selectLocked?: boolean;
}

export function BookingCard({ booking: b, selectable, selected, onSelect, onCancel, onEdit, loadCoBookers, selectLocked }: Props) {
  const slots = slotsOf(b);
  const done = isCancelled(b);
  const account = useAccount();
  const retryRequested = useRef(false);
  const needsCoBookers = Boolean(loadCoBookers) && b.co_bookers.length === 0;
  const fetched = useQuery({
    queryKey: keys.bookingCoBookers(b.booking_id),
    queryFn: () => api.bookingCoBookers(b.booking_id, retryRequested.current ? "user" : "bulk"),
    enabled: needsCoBookers,
    staleTime: Infinity,
  });
  const retryCoBookers = async () => {
    retryRequested.current = true;
    try {
      await fetched.refetch();
    } finally {
      retryRequested.current = false;
    }
  };
  // Keep known names visible while reporting failed or pending lookups separately.
  const coBookers = b.co_bookers.length > 0 ? b.co_bookers : (fetched.data ?? []);
  return (
    <article
      className={clsx(
        "flex flex-col gap-3 rounded-panel border bg-surface p-4 shadow-pop",
        selected ? "border-brand" : "border-line",
        done && "opacity-75",
      )}
      aria-label={`${b.facility}, ${b.start} to ${b.end}`}
    >
      <div className="flex gap-3">
        {selectable && onSelect && (
          <Checkbox
            className="mt-1"
            checked={selected ?? false}
            onChange={(on) => onSelect(b.booking_id, on)}
            aria-label={`Select ${b.facility} ${b.start}`}
          />
        )}
        {selectLocked && (
          <Checkbox className="mt-1" checked={false} disabled onChange={() => {}} aria-label={`${b.facility} ${b.start} cannot be selected: only the main booker can cancel it`} />
        )}
        <div className="flex min-w-0 flex-1 flex-col gap-1.5">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <span className="text-[15px] font-semibold">
            {b.start} – {b.end}
          </span>
          <span className="text-ink-3">{durationLabel(slots)}</span>
          <StatusChip status={b.status} />
        </div>
        <p className="font-medium">{b.facility}</p>
        <People
          booking={b}
          coBookers={coBookers}
          loading={needsCoBookers && fetched.isFetching}
          failed={needsCoBookers && fetched.isError}
          onRetry={() => { void retryCoBookers(); }}
        />
        {b.purpose && <p className="text-ink-2">{b.purpose}</p>}
        <dl className="flex flex-wrap gap-x-4 gap-y-1 text-[13px] text-ink-2">
          {b.use_type && (
            <div className="flex items-center gap-1.5">
              <dt className="sr-only">Use type</dt>
              <dd>{b.use_type}</dd>
            </div>
          )}
          {b.fee && (
            <div className="flex items-center gap-1.5">
              <Coins className="size-3.5 text-gold" aria-hidden />
              <dt className="sr-only">Fee</dt>
              <dd>{feeText(b.fee, account, "e-credits")}</dd>
            </div>
          )}
          {b.reference && (
            <div className="flex items-center gap-1.5">
              <dt className="sr-only">Reference</dt>
              <dd className="text-ink-3">{b.reference}</dd>
            </div>
          )}
        </dl>
        </div>
      </div>
      <div className="flex flex-wrap items-center justify-end gap-1.5" aria-label="Actions">
          <Button
            size="sm"
            variant="ghost"
            icon={<CalendarPlus className="size-3.5" />}
            onClick={() => downloadIcs(b, account)}
            aria-label={`Add ${b.facility} ${b.start} to calendar`}
          >
            Add to calendar
          </Button>
          <Button
            size="sm"
            variant="ghost"
            icon={<Repeat className="size-3.5" />}
            onClick={() => {
              goToHash(hrefFor("find", { focus: b.space_id, dur: String(slots) }));
            }}
          >
            Book again
          </Button>
          {!done && onEdit && (
            <Button size="sm" variant="secondary" icon={<Pencil className="size-3.5" />} onClick={() => onEdit(b)}>
              Edit
            </Button>
          )}
          {!done && onCancel && (
            <Button size="sm" variant="secondary" icon={<X className="size-3.5" />} onClick={() => onCancel(b)} className="text-danger">
              Cancel
            </Button>
          )}
          {!done && b.co_booker && (
            <>
              <LockedButton size="sm" icon={<Pencil className="size-3.5" />} reason={lockedReason(b)}>
                Edit
              </LockedButton>
              <LockedButton size="sm" icon={<X className="size-3.5" />} reason={lockedReason(b)}>
                Cancel
              </LockedButton>
            </>
          )}
      </div>
    </article>
  );
}
