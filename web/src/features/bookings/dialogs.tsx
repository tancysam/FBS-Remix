import { useMutation, useQuery } from "@tanstack/react-query";
import { useRef, useState, type ReactNode } from "react";
import { api, CELL, keys, type MyBooking } from "../../lib/api";
import { credits as creditText } from "../../lib/format";
import { goToHash, hrefFor } from "../../lib/route";
import { friendlyDate, indexToTime, longDate, timeToIndex } from "../../lib/time";
import { Button, Dialog, Input, Notice, Select } from "../../ui/kit";
import { describeRecord, feeById, listOf, messagesOf, slotsOf, str, type Rec } from "./shapes";

/** Optional extra on the success toast, e.g. a "Book again" undo path after a cancel. */
type ToastAction = { label: string; run: () => void };
type OnDone = (reply: Rec, okStatuses: Status[], toast: string, action?: ToastAction) => void;

/** What a confirm call can come back as. "preview" means we asked for a dry run. */
type Status = "preview" | "cancelled" | "updated" | "rejected" | "not_confirmed" | string;

type Phase = "form" | "preview" | "done";

const errorText = (err: unknown) => (err instanceof Error ? err.message : "Something went wrong. Try again.");

/** "Wed 25 Nov, 10:30 – 13:30", or just the times when the date is missing. */
const whenText = (date: string, start: string, end: string, today: string) =>
  `${date ? `${friendlyDate(date, today)}, ` : ""}${start} – ${end}`;

/**
 * `useModal` registers the close handler once, so Escape keeps the first `onClose`
 * it saw — which predates the confirm result. Route through a ref so every close
 * path (Escape, backdrop, X, Done) sees the latest state.
 */
function useCloseRef(close: () => void) {
  const ref = useRef(close);
  ref.current = close;
  return () => ref.current();
}

/**
 * Renders the outcome of a confirmed change honestly, including the ambiguous ones. A success says what is now true
 * (`title`, and the booking in `children`), not just that FBS answered.
 */
function Outcome({ reply, success, title, children }: { reply: Rec; success: Status[]; title: string; children?: ReactNode }) {
  const status = str(reply["status"]);
  const message = str(reply["message"]);
  if (success.includes(status)) {
    return (
      <Notice tone="ok" title={title}>
        {children}
      </Notice>
    );
  }
  if (status === "rejected") {
    return (
      <Notice tone="danger" title="FBS refused the change">
        <p>{message || "FBS rejected it without a reason."}</p>
      </Notice>
    );
  }
  // not_confirmed and anything else: FBS did not say yes, so we must not claim it worked.
  return (
    <Notice tone="warn" title="FBS did not confirm the change">
      <p>{message || "The reply was unclear. Check My bookings before trying again."}</p>
    </Notice>
  );
}

function Diff({ label, from, to }: { label: string; from: string; to: string }) {
  if (from === to) return null;
  return (
    <div className="grid grid-cols-[7rem_1fr] gap-x-3 gap-y-0.5">
      <dt className="text-ink-3">{label}</dt>
      <dd>
        {from && <span className="text-ink-3 line-through">{from}</span>} {from && "→"} <span className="font-medium">{to || "(empty)"}</span>
      </dd>
    </div>
  );
}

/** Side-by-side view of what `api.edit` says will happen. */
function Proposal({ current, proposed, fees }: { current: Rec; proposed: Rec; fees?: unknown }) {
  const a = describeRecord(current);
  const b = describeRecord(proposed);
  const feeNames = [...feeById(fees).values()].filter((n) => n && n !== "0" && n !== "0.00");
  const rows: ReactNode[] = [
    <Diff key="time" label="Time" from={`${a.start} – ${a.end}`} to={`${b.start} – ${b.end}`} />,
    <Diff key="purpose" label="Purpose" from={a.purpose} to={b.purpose} />,
    <Diff key="use" label="Use type" from={a.useType} to={b.useType} />,
    <Diff key="fee" label="Fee" from={creditText(a.fee)} to={creditText(b.fee)} />,
    <Diff key="for" label="Booked for" from={a.recipient} to={b.recipient} />,
  ].filter(Boolean);
  return (
    <div className="flex flex-col gap-3">
      <dl className="flex flex-col gap-1.5 rounded-control border border-line bg-surface-2 p-3 text-[13px]">
        {rows.length > 0 ? rows : <p className="text-ink-2">Nothing would change.</p>}
      </dl>
      {feeNames.length > 0 && <Notice tone="warn" title="Fee">Changing this booking costs {feeNames.map(creditText).join(", ")} e-credits.</Notice>}
    </div>
  );
}

export function CancelDialog({
  ids,
  bookings,
  today,
  onClose,
  onDone,
}: {
  ids: string[];
  bookings: MyBooking[];
  today: string;
  onClose: () => void;
  onDone: OnDone;
}) {
  const [phase, setPhase] = useState<Phase>("form");
  const [reason, setReason] = useState("");
  const [preview, setPreview] = useState<Rec | null>(null);
  const targets = bookings.filter((b) => ids.includes(b.booking_id));

  // The reason reviewed in the preview is what gets confirmed, not whatever the
  // field holds by the time the user clicks confirm.
  const [draftReason, setDraftReason] = useState<string | null>(null);
  const [result, setResult] = useState<Rec | null>(null);

  const run = useMutation({
    mutationFn: (v: { confirm: boolean; reason: string }) => api.cancel(ids, v.reason, v.confirm),
    onSuccess: (reply, v) => {
      if (v.confirm) {
        setPhase("done");
      } else {
        setPreview(reply);
        setPhase("preview");
      }
    },
  });

  // While FBS is cancelling, the dialog stays open: closing it would skip the outcome and the refresh of My bookings.
  const sending = run.isPending && phase === "preview";

  const close = () => {
    if (sending) return;
    if (!result) {
      onClose();
      return;
    }
    // FBS has no un-cancel, so a confirmed single cancel offers "Book again" on
    // the toast, reopening the board on the same room, day and length.
    const first = targets[0];
    const again: ToastAction | undefined =
      targets.length === 1 && first
        ? {
            label: "Book again",
            run: () => {
              goToHash(hrefFor("find", { date: first.date, focus: first.space_id, dur: String(slotsOf(first)) }));
            },
          }
        : undefined;
    onDone(result, ["cancelled"], ids.length > 1 ? `${ids.length} bookings cancelled.` : "Booking cancelled.", again);
  };

  return (
    <Dialog title={ids.length > 1 ? `Cancel ${ids.length} bookings` : "Cancel booking"} onClose={useCloseRef(close)}
      footer={
        phase === "done" ? (
          <Button variant="primary" data-autofocus onClick={close}>Done</Button>
        ) : (
          <>
            <Button disabled={sending} onClick={close}>Back</Button>
            {phase === "form" && (
              <Button
                variant="danger"
                data-autofocus
                busy={run.isPending}
                onClick={() => {
                  const r = reason.trim();
                  setDraftReason(r);
                  run.mutate({ confirm: false, reason: r });
                }}
              >
                Review cancellation
              </Button>
            )}
            {phase === "preview" && (
              <Button
                variant="danger"
                data-autofocus
                busy={run.isPending}
                onClick={() => void run.mutateAsync({ confirm: true, reason: draftReason ?? reason.trim() }).then(setResult).catch(() => undefined)}
              >
                Cancel {ids.length > 1 ? `${ids.length} bookings` : "booking"}
              </Button>
            )}
          </>
        )
      }
    >
      <div className="flex flex-col gap-4">
        {phase === "form" && (
          <>
            <ul className="flex flex-col gap-1.5 text-[13px]">
              {targets.map((b) => (
                <li key={b.booking_id} className="rounded-control border border-line bg-surface-2 px-3 py-2">
                  <span className="font-medium">{b.facility}</span> · {friendlyDate(b.date, today)} {b.start} – {b.end}
                  {b.reference && <span className="text-ink-3"> · {b.reference}</span>}
                </li>
              ))}
            </ul>
            <Input
              label="Reason (optional)"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="Why are you cancelling?"
            />
          </>
        )}
        {phase === "preview" && preview && (
          <>
            <p className="text-ink-2">
              Check before you cancel. Nothing is cancelled yet. {ids.length > 1 ? "These bookings" : "This booking"} will be cancelled:
            </p>
            <ul className="flex flex-col gap-1.5 text-[13px]">
              {listOf(preview["would_cancel"]).map((r, i) => {
                const d = describeRecord(r);
                const fee = feeById(preview["cancellation_fees"]).get(str(r["booking_id"]));
                return (
                  <li key={i} className="rounded-control border border-line bg-surface-2 px-3 py-2">
                    <p className="font-medium">{d.facility}</p>
                    <p className="text-ink-2">
                      {whenText(d.date, d.start, d.end, today)}
                      {d.reference && ` · ${d.reference}`}
                    </p>
                    {fee !== undefined && fee !== "" && (
                      <p className="text-ink-2">{Number(fee) > 0 ? `Cancellation fee: ${creditText(fee)} e-credits` : "No cancellation fee"}</p>
                    )}
                  </li>
                );
              })}
            </ul>
            {draftReason && <p className="text-[13px] text-ink-2">Reason: {draftReason}</p>}
            <p className="text-[13px] text-ink-2">FBS has no undo. Once cancelled, anyone can book this time.</p>
            {sending && (
              <p className="text-[13px] font-medium" role="status">
                Cancelling with FBS. This can take a few seconds.
              </p>
            )}
          </>
        )}
        {phase === "done" && result && (
          <>
            <Outcome reply={result} success={["cancelled"]} title={ids.length > 1 ? `${ids.length} bookings cancelled` : "Booking cancelled"}>
              <ul className="flex flex-col gap-0.5">
                {targets.map((b) => (
                  <li key={b.booking_id}>
                    <span className="font-medium">{b.facility}</span> · {whenText(b.date, b.start, b.end, today)}
                  </li>
                ))}
              </ul>
              <p>{targets.length > 1 ? "They are" : "It is"} no longer yours, and the time is open to others.</p>
            </Outcome>
            {messagesOf(result["fbs_messages"]).map((m, i) => (
              <p key={i} className="text-[13px] text-ink-2">{m}</p>
            ))}
            {listOf(result["still_active"]).length > 0 && (
              <p className="text-[13px] text-ink-2">
                Still active: {listOf(result["still_active"]).map((r) => str(r["reference"])).join(", ")}
              </p>
            )}
          </>
        )}
        {run.isError && <Notice tone="danger">{errorText(run.error)}</Notice>}
      </div>
    </Dialog>
  );
}

export function EditDialog({
  booking: b,
  today,
  onClose,
  onDone,
}: {
  booking: MyBooking;
  today: string;
  onClose: () => void;
  onDone: OnDone;
}) {
  const [purpose, setPurpose] = useState(b.purpose);
  const [useType, setUseType] = useState(b.use_type);
  const [start, setStart] = useState(b.start);
  const [end, setEnd] = useState(b.end);
  const [phase, setPhase] = useState<Phase>("form");
  const [preview, setPreview] = useState<Rec | null>(null);
  const [result, setResult] = useState<Rec | null>(null);
  // The exact changes FBS previewed; the confirm sends these, not live form state.
  const [draft, setDraft] = useState<{ purpose: string; useType: string; start: string; end: string } | null>(null);

  const run = useMutation({
    mutationFn: (v: { confirm: boolean; changes: { purpose: string; useType: string; start: string; end: string } }) =>
      api.edit(b.booking_id, v.changes, v.confirm),
    onSuccess: (reply, v) => {
      if (v.confirm) setPhase("done");
      else {
        setPreview(reply);
        setPhase("preview");
      }
    },
  });

  // The room's day on the board, so times stay inside the free stretch around
  // this booking (its own slots count as free) and conflicts are impossible.
  // My Bookings rows can come without the room's id; FBS's edit record has it.
  const day = useQuery({
    queryKey: keys.bookingDay(b.booking_id, b.date),
    queryFn: async () => {
      const roomId = b.space_id || (await api.bookingRoom(b.booking_id, "visible"));
      return api.schedule(b.date, [roomId], false, "visible");
    },
  });
  const room = day.data?.rooms[0];
  const ownStart = timeToIndex(b.start);
  const ownEnd = timeToIndex(b.end);
  let lo = 0;
  let hi = 48;
  if (room) {
    lo = ownStart;
    hi = ownEnd;
    const free = (i: number) => room.cells[i] === CELL.free || (i >= ownStart && i < ownEnd);
    while (lo > 0 && free(lo - 1)) lo--;
    while (hi < 48 && free(hi)) hi++;
  }
  const startOptions = Array.from({ length: Math.max(0, hi - lo) }, (_, k) => lo + k);
  const endOptions = Array.from({ length: Math.max(0, hi - timeToIndex(start)) }, (_, k) => timeToIndex(start) + 1 + k);
  const boundary = (i: number) => (i >= 48 ? "24:00" : indexToTime(i));

  const changed = purpose.trim() !== b.purpose || useType.trim() !== b.use_type || start !== b.start || end !== b.end;
  const invalid = !purpose.trim() ? "Give a purpose." : end <= start ? "End time must be after the start time." : "";

  // While FBS is saving, the dialog stays open: closing it would skip the outcome and the refresh of My bookings.
  const sending = run.isPending && phase === "preview";

  const close = () => {
    if (sending) return;
    if (result) onDone(result, ["updated"], "Booking updated.");
    else onClose();
  };

  return (
    <Dialog title={`Edit ${b.facility}`} onClose={useCloseRef(close)}
      footer={
        phase === "done" ? (
          <Button variant="primary" data-autofocus onClick={close}>Done</Button>
        ) : (
          <>
            <Button disabled={sending} onClick={close}>Back</Button>
            {phase === "form" && (
              <Button
                variant="primary"
                data-autofocus
                busy={run.isPending}
                disabled={!changed || Boolean(invalid)}
                onClick={() => {
                  const changes = { purpose: purpose.trim(), useType: useType.trim(), start, end };
                  setDraft(changes);
                  run.mutate({ confirm: false, changes });
                }}
              >
                Review changes
              </Button>
            )}
            {phase === "preview" && draft && (
              <Button
                variant="primary"
                data-autofocus
                busy={run.isPending}
                onClick={() => void run.mutateAsync({ confirm: true, changes: draft }).then(setResult).catch(() => undefined)}
              >
                Save changes
              </Button>
            )}
          </>
        )
      }
    >
      <div className="flex flex-col gap-4">
        {phase === "form" && (
          <>
            <p className="text-ink-2">
              {longDate(b.date)} · currently {b.start} – {b.end}
            </p>
            <div className="grid grid-cols-2 gap-3">
              <Select
                label="Start"
                value={start}
                disabled={!room}
                options={startOptions.map((i) => ({ value: indexToTime(i), label: indexToTime(i) }))}
                onChange={(next) => {
                  setStart(next);
                  setEnd((current) => (current <= next ? boundary(timeToIndex(next) + 1) : current));
                }}
              />
              <Select
                label="End"
                value={end}
                disabled={!room}
                options={endOptions.map((i) => ({ value: boundary(i), label: boundary(i) }))}
                onChange={setEnd}
              />
            </div>
            {day.isPending && <p className="text-[13px] text-ink-3">Checking when this room is free that day…</p>}
            {day.isError && (
              <Notice
                tone="warn"
                title="Availability unchecked"
                action={
                  <Button variant="ghost" size="sm" onClick={() => day.refetch()}>
                    Try again
                  </Button>
                }
              >
                Could not check when {b.facility} is free, so start and end cannot be changed. Editing purpose and
                use type still works.
              </Notice>
            )}
            {room && (
              <p className="text-[13px] text-ink-3">
                {b.facility} is free {indexToTime(lo)} – {boundary(hi)} on this day, so the choices stay inside that stretch.
              </p>
            )}
            <Input label="Purpose" value={purpose} onChange={(e) => setPurpose(e.target.value)} />
            <Input label="Use type" hint="Name or ID, e.g. Academic - Self Study" value={useType} onChange={(e) => setUseType(e.target.value)} />
            {invalid && <Notice tone="warn">{invalid}</Notice>}
          </>
        )}
        {phase === "preview" && preview && (
          <>
            <p className="text-ink-2">Nothing is saved yet. This is what will change:</p>
            <Proposal current={(preview["current"] ?? {}) as Rec} proposed={(preview["proposed"] ?? {}) as Rec} fees={preview["edit_fees"]} />
            {sending && (
              <p className="text-[13px] font-medium" role="status">
                Saving the change with FBS. This can take a few seconds.
              </p>
            )}
          </>
        )}
        {phase === "done" && result && (
          <>
            <Outcome reply={result} success={["updated"]} title="Booking updated">
              <p>
                <span className="font-medium">{b.facility}</span> · {whenText(b.date, draft?.start ?? b.start, draft?.end ?? b.end, today)}
              </p>
              {draft?.purpose && <p>{draft.purpose}</p>}
            </Outcome>
            {result["replaced_by"] && (
              <p className="text-[13px] text-ink-2">
                The booking was re-created as {str((result["replaced_by"] as Rec)["reference"])} — the old reference no longer applies.
              </p>
            )}
          </>
        )}
        {run.isError && <Notice tone="danger">{errorText(run.error)}</Notice>}
      </div>
    </Dialog>
  );
}
