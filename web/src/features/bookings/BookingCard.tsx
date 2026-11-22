import clsx from "clsx";
import { CalendarPlus, Coins, Pencil, Repeat, Users, X } from "lucide-react";
import type { MyBooking } from "../../lib/api";
import { credits as creditText } from "../../lib/format";
import { durationLabel } from "../../lib/time";
import { goToHash, hrefFor } from "../../lib/route";
import { Button, Checkbox } from "../../ui/kit";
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

interface Props {
  booking: MyBooking;
  selectable?: boolean;
  selected?: boolean;
  onSelect?: (id: string, on: boolean) => void;
  onCancel?: (b: MyBooking) => void;
  onEdit?: (b: MyBooking) => void;
}

export function BookingCard({ booking: b, selectable, selected, onSelect, onCancel, onEdit }: Props) {
  const slots = slotsOf(b);
  const done = isCancelled(b);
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
        <div className="flex min-w-0 flex-1 flex-col gap-1.5">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <span className="text-[15px] font-semibold">
            {b.start} – {b.end}
          </span>
          <span className="text-ink-3">{durationLabel(slots)}</span>
          <StatusChip status={b.status} />
        </div>
        <p className="font-medium">{b.facility}</p>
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
              <dd>{creditText(b.fee)} e-credits</dd>
            </div>
          )}
          {b.co_bookers.length > 0 && (
            <div className="flex items-center gap-1.5">
              <Users className="size-3.5" aria-hidden />
              <dt className="sr-only">Co-bookers</dt>
              {/* One span per co-booker so a comma can never wrap to the start of a line. */}
              <dd>
                {b.co_bookers.map((c, i) => (
                  <span key={i}>
                    {c}
                    {i < b.co_bookers.length - 1 && ", "}
                  </span>
                ))}
              </dd>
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
      <div className="flex w-full flex-wrap items-center justify-end gap-1.5" aria-label="Actions">
        <Button
          size="sm"
          variant="ghost"
          icon={<CalendarPlus className="size-3.5" />}
          onClick={() => downloadIcs(b)}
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
      </div>
    </article>
  );
}
