import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CircleCheck } from "lucide-react";
import { useState, type ReactNode } from "react";
import { api, ApiError, CELL, keys, type MyBooking } from "../../lib/api";
import { feesText, feeText } from "../../lib/account";
import { useAccount, useCloseRef, useRefreshAfterChange } from "../../lib/hooks";
import { credits as creditText } from "../../lib/format";
import { goToHash, hrefFor } from "../../lib/route";
import { friendlyDate, indexToTime, longDate, timeToIndex } from "../../lib/time";
import { Button, Dialog, Input, Notice, Select } from "../../ui/kit";
import { describeRecord, feeById, isCharge, listOf, slotsOf, str, type Rec } from "./shapes";

/** Optional extra on the success toast, e.g. a "Book again" undo path after a cancel. */
type ToastAction = { label: string; run: () => void };
type OnDone = (reply: Rec, okStatuses: Status[], toast: string, action?: ToastAction) => void;

/** What a confirm call can come back as. "preview" means we asked for a dry run. */
type Status = "preview" | "cancelled" | "updated" | "rejected" | "not_confirmed" | string;

type Phase = "form" | "preview" | "done";

const errorText = (err: unknown) => (err instanceof Error ? err.message : "Something went wrong. Try again.");

/** The change was sent but FBS gave no clear answer, so it may have gone through and must not be offered again. */
const unsureWrite = (err: unknown) => err instanceof ApiError && err.writeSent;

/** "Wed 25 Nov, 10:30 – 13:30", or just the times when the date is missing. */
const whenText = (date: string, start: string, end: string, today: string) =>
  `${date ? `${friendlyDate(date, today)}, ` : ""}${start} – ${end}`;

/** What an edit sends. A use type is left out unless one was picked. */
type Changes = { purpose: string; useType?: string; start: string; end: string };

/** The confirmation a finished change opens with, the same as a new booking's and a request's. */
function Success({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="rise flex flex-col items-center gap-2 rounded-panel bg-ok-soft px-4 py-6 text-center text-ok">
      <CircleCheck className="size-10" aria-hidden />
      <h3 className="text-lg font-semibold" role="status">
        {title}
      </h3>
      {children && <div className="text-[13px]">{children}</div>}
    </div>
  );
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
      <Success title={title}>{children}</Success>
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
  const account = useAccount();
  const a = describeRecord(current);
  const b = describeRecord(proposed);
  const feeNames = [...feeById(fees).values()].filter(isCharge);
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
      {feeNames.length > 0 && <Notice tone="warn" title="Fee">Changing this booking costs {feesText(feeNames, account, ", ", "e-credits")}.</Notice>}
    </div>
  );
}

/** One booking as the cancel dialog shows it: the room, then when, then anything else worth knowing. */
function BookingCard({ facility, when, reference, children }: { facility: string; when: string; reference?: string; children?: ReactNode }) {
  return (
    <li className="rounded-control border border-line bg-surface-2 px-3 py-2 text-[13px]">
      <p className="font-medium">{facility}</p>
      <p className="text-ink-2">
        {when}
        {reference && ` · ${reference}`}
      </p>
      {children}
    </li>
  );
}

/**
 * Cancelling one or more bookings. The dialog asks the question with the bookings in front of you, and the fee FBS
 * would charge, read when it opens. One confirm sends it, and the answer says what My bookings shows afterwards: a
 * cancel only counts once the booking is gone from it.
 */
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
  const refresh = useRefreshAfterChange();
  const account = useAccount();
  const [reason, setReason] = useState("");
  const [result, setResult] = useState<Rec | null>(null);
  const targets = bookings.filter((b) => ids.includes(b.booking_id));
  const many = ids.length > 1;
  const noun = many ? `${ids.length} bookings` : "booking";

  // The dry run: reads only, so it runs as soon as the dialog opens.
  const preview = useQuery({
    queryKey: keys.cancelPreview(ids),
    queryFn: () => api.cancel(ids, "", false),
    retry: false,
    staleTime: 0,
    gcTime: 0,
  });
  const fees = feeById(preview.data?.["cancellation_fees"]);

  const run = useMutation({
    mutationFn: (why: string) => api.cancel(ids, why, true),
    onSuccess: (reply) => {
      setResult(reply);
      // My bookings behind the dialog catches up now, not only after Done.
      refresh();
    },
    onError: (err) => {
      if (unsureWrite(err)) refresh();
    },
  });
  const unsure = unsureWrite(run.error);
  // While FBS is cancelling, the dialog stays open: closing it would hide the answer.
  const sending = run.isPending;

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
      targets.length === 1 && first && result["status"] === "cancelled"
        ? {
            label: "Book again",
            run: () => {
              goToHash(hrefFor("find", { date: first.date, focus: first.space_id, dur: String(slotsOf(first)) }));
            },
          }
        : undefined;
    onDone(result, ["cancelled"], many ? `${ids.length} bookings cancelled.` : "Booking cancelled.", again);
  };

  const feeLine = (id: string) => {
    if (preview.isPending) return <p className="text-ink-3">Checking the cancellation fee…</p>;
    const fee = fees.get(id);
    if (fee === undefined || fee === "") return null;
    return <p className="text-ink-2">{Number(fee) > 0 ? `Cancellation fee: ${feeText(fee, account, "e-credits")}` : "No cancellation fee"}</p>;
  };

  return (
    <Dialog title={result ? (many ? "Cancel bookings" : "Cancel booking") : `Cancel ${many ? `these ${ids.length} bookings` : "this booking"}?`} onClose={useCloseRef(close)}
      footer={
        result ? (
          <Button variant="primary" data-autofocus onClick={close}>Done</Button>
        ) : (
          <>
            <Button disabled={sending} onClick={close}>{unsure ? "Close" : `Keep ${noun}`}</Button>
            {!unsure && (
              <Button
                variant="danger"
                data-autofocus
                disabled={!preview.isSuccess}
                busy={sending}
                onClick={() => run.mutate(reason.trim())}
              >
                Cancel {noun}
              </Button>
            )}
          </>
        )
      }
    >
      <div className="flex flex-col gap-4">
        {result ? (
          <CancelOutcome result={result} targets={targets} today={today} />
        ) : (
          <>
            <ul className="flex flex-col gap-1.5">
              {targets.map((b) => (
                <BookingCard key={b.booking_id} facility={b.facility} when={whenText(b.date, b.start, b.end, today)} reference={b.reference}>
                  {feeLine(b.booking_id)}
                </BookingCard>
              ))}
            </ul>
            {preview.isError && (
              <Notice tone="danger" title="Could not check this with FBS" action={<Button size="sm" onClick={() => void preview.refetch()}>Try again</Button>}>
                {errorText(preview.error)} Nothing has been cancelled.
              </Notice>
            )}
            <Input
              label="Reason (optional)"
              value={reason}
              disabled={sending}
              onChange={(e) => setReason(e.target.value)}
              placeholder="Why are you cancelling?"
            />
            <p className="text-[13px] text-ink-2">
              You cannot undo this. {many ? "The times are" : "The time is"} open to anyone to book as soon as you cancel.
            </p>
            {sending && (
              <p className="text-[13px] font-medium" role="status">
                Cancelling with FBS, then checking My bookings. This can take a few seconds.
              </p>
            )}
            {run.isError && (
              <Notice tone="danger" title={unsure ? "FBS did not say whether it cancelled" : "The cancel did not go through"}>
                {errorText(run.error)}
              </Notice>
            )}
          </>
        )}
      </div>
    </Dialog>
  );
}

/** What My bookings showed after the cancel, booking by booking. */
function CancelOutcome({ result, targets, today }: { result: Rec; targets: MyBooking[]; today: string }) {
  const status = str(result["status"]);
  const message = str(result["message"]);
  const still = new Set(listOf(result["still_active"]).map((r) => str(r["booking_id"])));
  const many = targets.length > 1;
  const cards = (
    <ul className="flex flex-col gap-1.5">
      {targets.map((b) => (
        <BookingCard key={b.booking_id} facility={b.facility} when={whenText(b.date, b.start, b.end, today)} reference={b.reference}>
          {result["verified"] === true && (
            <p className={still.has(b.booking_id) ? "font-medium text-danger" : "font-medium text-ok"}>
              {still.has(b.booking_id) ? "Still in My bookings" : "Gone from My bookings"}
            </p>
          )}
        </BookingCard>
      ))}
    </ul>
  );
  // FBS's own words, once: its reasons for not cancelling, or anything it said alongside.
  const fbsSaid = message && <p className="text-[13px] text-ink-2">FBS said: {message}</p>;

  if (status === "cancelled") {
    return (
      <>
        <Success title={many ? `${targets.length} bookings cancelled` : "Booking cancelled"} />
        {cards}
        {fbsSaid}
      </>
    );
  }
  if (result["verified"] === false) {
    return (
      <>
        <Notice tone="warn" title="Cancel sent, but not checked">
          <p>FBS was asked to cancel, but My bookings could not be read afterwards. Check My bookings before booking or cancelling again.</p>
        </Notice>
        {cards}
        {fbsSaid}
      </>
    );
  }
  const kept = targets.filter((b) => still.has(b.booking_id)).length;
  const keptText = kept === targets.length ? (many ? "They are all still yours." : "It is still yours.") : `${kept} of ${targets.length} are still yours.`;
  return (
    <>
      <Notice tone={status === "rejected" ? "danger" : "warn"} title={status === "rejected" ? "FBS did not cancel it" : "FBS did not confirm the cancellation"}>
        {message && <p>{message}</p>}
        <p>
          {keptText}
          {status !== "rejected" && ` My bookings still lists ${kept === 1 ? "it" : "them"}, so you can try again.`}
        </p>
      </Notice>
      {cards}
    </>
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
  // Null until a use type is picked: the booking keeps the one it has.
  const [pickedUseType, setPickedUseType] = useState<string | null>(null);
  const [start, setStart] = useState(b.start);
  const [end, setEnd] = useState(b.end);
  const [phase, setPhase] = useState<Phase>("form");
  const [preview, setPreview] = useState<Rec | null>(null);
  const [result, setResult] = useState<Rec | null>(null);
  // The exact changes FBS previewed; the confirm sends these, not live form state.
  const [draft, setDraft] = useState<Changes | null>(null);

  const refresh = useRefreshAfterChange();
  const run = useMutation({
    mutationFn: (v: { confirm: boolean; changes: Changes }) =>
      api.edit(b.booking_id, v.changes, v.confirm),
    onSuccess: (reply, v) => {
      if (v.confirm) setPhase("done");
      else {
        setPreview(reply);
        setPhase("preview");
      }
    },
    onError: (err) => {
      if (unsureWrite(err)) refresh();
    },
  });
  // Only a confirm is a write, so only a confirm can end here.
  const unsure = unsureWrite(run.error);

  // The room's day on the board, so times stay inside the free stretch around
  // this booking (its own slots count as free) and conflicts are impossible.
  // My Bookings rows can come without the room's id; FBS's edit record has it,
  // with the use types its own edit page offers, so that record is read once for both.
  const queryClient = useQueryClient();
  const choicesQuery = {
    queryKey: keys.bookingEditChoices(b.booking_id),
    queryFn: () => api.bookingEditChoices(b.booking_id, "visible"),
  };
  const choices = useQuery(choicesQuery);
  const day = useQuery({
    queryKey: keys.bookingDay(b.booking_id, b.date),
    queryFn: async () => {
      const roomId = b.space_id || (await queryClient.ensureQueryData(choicesQuery)).room || (await api.bookingRoom(b.booking_id, "visible"));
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

  const currentUseType = choices.data?.use_type ?? "";
  const useType = pickedUseType ?? currentUseType;
  const useTypes = choices.data?.use_types ?? [];
  // A use type FBS no longer offers is still shown as the booking's own, so the field never looks empty.
  const useTypeOptions =
    currentUseType && !useTypes.some((u) => u.id === currentUseType) ? [{ id: currentUseType, name: b.use_type || currentUseType }, ...useTypes] : useTypes;
  const useTypeChanged = pickedUseType !== null && pickedUseType !== currentUseType;

  const changed = purpose.trim() !== b.purpose || useTypeChanged || start !== b.start || end !== b.end;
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
            {phase === "preview" && !unsure ? (
              <Button
                disabled={sending}
                onClick={() => {
                  run.reset();
                  setPhase("form");
                }}
              >
                Back to edit
              </Button>
            ) : (
              <Button onClick={close}>Close</Button>
            )}
            {phase === "form" && (
              <Button
                variant="primary"
                data-autofocus
                busy={run.isPending}
                disabled={!changed || Boolean(invalid)}
                onClick={() => {
                  // Only a use type that was picked is sent, by its ID, so FBS never has to guess from a name.
                  const changes: Changes = { purpose: purpose.trim(), useType: useTypeChanged ? useType : undefined, start, end };
                  setDraft(changes);
                  run.mutate({ confirm: false, changes });
                }}
              >
                Review changes
              </Button>
            )}
            {phase === "preview" && draft && !unsure && (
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
                title={`Could not check when ${b.facility} is free`}
                action={
                  <Button variant="ghost" size="sm" onClick={() => day.refetch()}>
                    Try again
                  </Button>
                }
              >
                The start and end stay as they are until this loads. You can still change the purpose and use type.
              </Notice>
            )}
            {room && (
              <p className="text-[13px] text-ink-3">
                {b.facility} is free {indexToTime(lo)} – {boundary(hi)} on this day, so the choices stay inside that stretch.
              </p>
            )}
            <Input label="Purpose" value={purpose} onChange={(e) => setPurpose(e.target.value)} />
            <Select
              label="Use type"
              value={useType}
              disabled={!choices.data || useTypeOptions.length === 0}
              hint={choices.isError ? "Could not load the use types from FBS, so this stays as it is. Close and reopen to try again." : undefined}
              placeholder="Choose one"
              options={
                choices.data
                  ? useTypeOptions.map((u) => ({ value: u.id, label: u.name }))
                  : [{ value: "", label: choices.isPending ? "Loading…" : b.use_type || "Not set" }]
              }
              onChange={setPickedUseType}
            />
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
                FBS saved this as a new booking, {str((result["replaced_by"] as Rec)["reference"])}. The old reference no longer works.
              </p>
            )}
          </>
        )}
        {run.isError && (
          <Notice tone="danger" title={unsure ? "FBS did not say whether it saved the change" : undefined}>
            {errorText(run.error)}
          </Notice>
        )}
      </div>
    </Dialog>
  );
}
