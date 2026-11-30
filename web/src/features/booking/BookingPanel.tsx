import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, CalendarCheck, Check, CircleCheck, Clock, Coins, MapPin, Minus, Plus, ShieldCheck, Users } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { api, ApiError, type BookingDraft, type BookingReply, keys } from "../../lib/api";
import { useDebounced, useRefreshAfterChange, useSession } from "../../lib/hooks";
import { showOriginalSite } from "../../lib/host";
import type { PanelMode } from "../../lib/layout";
import { linkFor } from "../../lib/route";
import { creditBalance, feesText, feeText, shortOfCredits } from "../../lib/account";
import { credits as creditText } from "../../lib/format";
import { useStored } from "../../lib/store";
import { PanelShell } from "./PanelShell";
import { durationLabel, friendlyDate, indexToTime, longDate, timeToIndex } from "../../lib/time";
import { Button, Checkbox, Chip, IconButton, Input, Notice, Select, useToast } from "../../ui/kit";
import type { Selection } from "../board/model";
import { locate } from "../map/floors";
import type { BookingFields } from "./editor";
import { useBookingRecents } from "./BookingRecents";
import { CoBookerPicker, personKey, personName } from "./CoBookerPicker";
import { explainBookingProblem } from "./explain";
import { typeUsage } from "../../lib/limits";
import { TermsDeclaration } from "./Terms";

const QUICK = [1, 2, 3, 4, 6];


function Stepper({ label, value, onDown, onUp, canDown, canUp }: { label: string; value: string; onDown: () => void; onUp: () => void; canDown: boolean; canUp: boolean }) {
  return (
    <div className="flex flex-1 flex-col gap-1">
      <span className="text-xs font-medium text-ink-2">{label}</span>
      <div className="flex h-10 items-center justify-between rounded-control border border-line-strong bg-surface px-1">
        <IconButton label={`${label} 30 minutes earlier`} disabled={!canDown} onClick={onDown}>
          <Minus className="size-4" />
        </IconButton>
        <span className="text-[15px] font-semibold" aria-live="polite">
          {value}
        </span>
        <IconButton label={`${label} 30 minutes later`} disabled={!canUp} onClick={onUp}>
          <Plus className="size-4" />
        </IconButton>
      </div>
    </div>
  );
}

export function Row({ icon, label, children }: { icon: React.ReactNode; label: string; children: React.ReactNode }) {
  return (
    <div className="flex items-start gap-3 py-2">
      <span className="mt-0.5 text-ink-3">{icon}</span>
      <div className="min-w-0 flex-1">
        <dt className="text-xs text-ink-3">{label}</dt>
        <dd className="font-medium break-words">{children}</dd>
      </div>
    </div>
  );
}

/**
 * What went wrong with checking or confirming this booking, led by the cause
 * and followed by the way out. The room, date and time are left out: the panel
 * shows them right above.
 */
function SlotProblem({ error, during, picked, usage, onShorten, onRetry }: {
  error: Error;
  /** A failed confirm must say whether anything was booked. */
  during: "check" | "confirm";
  picked: number;
  /** What you already have that day in rooms of this type, which share one allowance. */
  usage: { label?: string; slots: number; count: number };
  onShorten: (slots: number) => void;
  onRetry: () => void;
}) {
  const problem = explainBookingProblem(error.message, error instanceof ApiError ? error.code : undefined);
  const confirming = during === "confirm";
  // Rule checks run before anything is sent to FBS, so a refusal means nothing was booked.
  const nothing = confirming ? "Nothing was booked. " : "";
  const b = (slots: number) => <strong className="font-semibold">{durationLabel(slots)}</strong>;
  const button = (label: string, onClick = onRetry, primary = false) => (
    <Button size="sm" variant={primary ? "primary" : "secondary"} onClick={onClick}>
      {label}
    </Button>
  );
  // When FBS did not answer a confirm, the booking may exist, so send people to check before trying again.
  const checkBookings = (
    <a className="inline-flex min-h-8 items-center font-semibold underline" href={linkFor("bookings")}>
      Check My bookings
    </a>
  );
  const show = (title: string, detail: React.ReactNode, action?: React.ReactNode) => (
    <Notice tone="danger" title={title} action={action}>
      <span className="text-ink">{detail}</span>
    </Notice>
  );

  switch (problem.kind) {
    case "limit": {
      // FBS's limit is for the room type, so bookings in other rooms of the type count too.
      const kind = usage.label ?? "Rooms of this type";
      // "Meeting pods" reads "in meeting pods"; "SMUC rooms" keeps its capitals.
      const where = usage.label ? `in ${/^[A-Z]{2}/.test(usage.label) ? usage.label : usage.label[0]!.toLowerCase() + usage.label.slice(1)}` : "in rooms of this type";
      const count = problem.bookings === undefined ? "" : ` and ${problem.bookings} ${problem.bookings === 1 ? "booking" : "bookings"}`;
      const title = `${kind} allow ${durationLabel(problem.slots)}${count} a ${problem.period}`;
      // Only a daily limit can be checked against the bookings already listed for that day.
      const daily = problem.period === "day";
      const already = daily ? Math.min(usage.slots, problem.slots) : 0;
      const left = problem.slots - already;
      const noMore = daily && problem.bookings !== undefined && usage.count >= problem.bookings;
      let detail: React.ReactNode;
      if (noMore) {
        const n = usage.count === 1 ? "a booking" : `${usage.count} bookings`;
        detail = <>{nothing}You already have {n} {where} that day. Pick another type of room or another day.</>;
      } else if (left <= 0) detail = <>{nothing}You already have {b(already)} booked {where} that day. Pick another type of room or another day.</>;
      else if (already > 0) detail = <>{nothing}You already have {b(already)} booked {where} that day, so {b(left)} is left. You picked {b(picked)}.</>;
      else detail = <>{nothing}You picked {b(picked)}. Shorten it to {b(left)} or less.</>;
      const fix = !noMore && left > 0 && left < picked;
      return show(title, detail, fix ? button(`Shorten to ${durationLabel(left)}`, () => onShorten(left), true) : button("Check again"));
    }
    case "taken":
      return show(
        `${problem.time} is no longer free`,
        `${nothing}${problem.status === "closed" ? "FBS has closed it for booking" : "Someone else has it now"}. Pick another time on the board.`,
        button("Refresh board"),
      );
    case "past":
      return show("This time has already passed", `${nothing}Pick a later start time.`, button("Refresh board"));
    case "refused":
      return show("FBS will not take this booking", `${nothing}${problem.reason}`, button("Check again"));
    case "signed-out":
      return show(
        "You are signed out of FBS",
        confirming ? "Sign in on the FBS page. Then check My bookings before trying again, in case it went through." : "Sign in on the FBS page, then try again.",
        <>
          {button("Go to the FBS page", showOriginalSite, true)}
          {confirming && checkBookings}
        </>,
      );
    case "offline":
      return confirming
        ? show("FBS did not answer", "This booking may have gone through. Check My bookings before trying again.", checkBookings)
        : show("Cannot reach FBS", problem.message, button("Try again"));
    case "failed":
      return confirming
        ? show("Not sure the booking went through", `${problem.message} Check My bookings before trying again.`, checkBookings)
        : show("Could not check this time", problem.message, button("Try again"));
  }
}

export interface BookingPanelProps {
  fields: BookingFields;
  onFields: (patch: Partial<BookingFields>) => void;
  selection: Selection;
  date: string;
  today: string;
  /** The free stretch the selection sits in; the time can be moved anywhere inside it. */
  bounds: { from: number; to: number };
  onChange: (selection: Selection) => void;
  /** Called as soon as FBS accepts the booking, before the schedule refreshes. */
  onBooked: () => void;
  onClose: () => void;
  /** Where the panel sits (lib/layout.ts). */
  mode: PanelMode;
}

/**
 * The whole booking in one place: adjust the time, fill in what FBS needs,
 * review, confirm. FBS is asked for a dry run on every change, so the fee and
 * the rules shown are the ones it will apply.
 */
export function BookingPanel({ fields, onFields, selection, date, today, bounds, onChange, onBooked, onClose, mode }: BookingPanelProps) {
  const { roomId, roomName, from, to } = selection;
  const place = useMemo(() => locate(roomName), [roomName]);
  const toast = useToast();
  const client = useQueryClient();
  const refresh = useRefreshAfterChange();
  const session = useSession();

  const { purpose, useType, bookingUsage, courseCode, people, invite } = fields;
  const [step, setStep] = useState<"form" | "review" | "done">("form");
  const [outcome, setOutcome] = useState<BookingReply | null>(null);
  // Asked for again on every new booking, as FBS does.
  const [accepted, setAccepted] = useState(false);

  const { recentPurposes, recentPeople, remember } = useBookingRecents();
  const [lastUseType, setLastUseType] = useStored("fbs.lastUseType", "");

  // A different room starts a new booking; a different time keeps what you typed.
  useEffect(() => {
    setStep("form");
    setOutcome(null);
    setAccepted(false);
  }, [roomId, date]);
  useEffect(() => {
    setStep((s) => (s === "review" ? "form" : s));
  }, [from, to]);

  const draft: BookingDraft = {
    spaceId: roomId,
    date,
    start: indexToTime(from),
    end: indexToTime(to),
    purpose: purpose.trim(),
    useType,
    bookingUsage: bookingUsage || undefined,
    courseCode: courseCode || undefined,
    coBookers: people.map(personKey),
    sendCalendarInvite: invite,
  };
  // The dry run only depends on the purpose being present, not on each letter typed.
  const draftKey = JSON.stringify([roomId, date, from, to, useType, bookingUsage, courseCode, people.map((p) => p.id), purpose.trim() !== "", invite]);
  const draftRef = useRef(draft);
  draftRef.current = draft;

  const previewKey = useDebounced(draftKey, 350);
  const preview = useQuery({
    queryKey: ["preview", previewKey],
    queryFn: () => api.book(draftRef.current),
    enabled: step !== "done",
    placeholderData: (prev) => prev,
    staleTime: 0,
    gcTime: 0,
    retry: false,
  });
  const options = preview.data?.options;
  // After a failed dry run the last good reply is out of date, so its fee must not be shown.
  const line = preview.isError ? undefined : preview.data?.would_book?.[0];
  const required = options?.co_bookers_required ?? 0;
  const settled = !preview.isFetching && previewKey === draftKey;
  const ready = settled && preview.data?.status === "preview";
  // As on the FBS form: a course is asked for, and required, only for the use type FBS names as academic.
  const academic = Boolean(options?.academic_use_type) && useType === options?.academic_use_type;
  const needsCourse = academic && (options?.course_codes.length ?? 0) > 0;
  useEffect(() => {
    if (options && !academic && courseCode) onFields({ courseCode: "" });
  }, [options, academic, courseCode, onFields]);

  useEffect(() => {
    if (useType || !options) return;
    const remembered = options.use_types.find((u) => u.name === lastUseType);
    const only = options.use_types.length === 1 ? options.use_types[0] : undefined;
    if (remembered ?? only) onFields({ useType: (remembered ?? only)!.id });
  }, [options, useType, lastUseType, onFields]);

  // Booking two places at once is almost always a slip, so say so before the review step.
  // A booking someone else made and added you to is still a clash, but it is not yours and uses none of your
  // limits, so say whose it is. Your own clash is the likelier slip, so it is the one shown when there are both.
  const mine = useQuery({ queryKey: keys.bookings(), queryFn: () => api.bookings(), staleTime: 60_000 });
  const clashes = step === "done" ? [] : (mine.data?.bookings ?? []).filter(
    (b) => b.date === date && !/cancel|withdraw|reject/i.test(b.status) && timeToIndex(b.start) < to && timeToIndex(b.end) > from,
  );
  const clash = clashes.find((b) => !b.co_booker) ?? clashes[0];
  const fee = Number(line?.fee);
  // Staff are not held to e-credits, as on FBS itself, and their fee is in dollars (lib/account.ts).
  const credits = creditBalance(session.data);
  const short = shortOfCredits(fee, session.data);

  const missing = useMemo(() => {
    const list: string[] = [];
    if (!purpose.trim()) list.push("Add a purpose");
    if (options && options.use_types.length > 0 && !useType) list.push("Choose a use type");
    if (needsCourse && !courseCode) list.push("Choose a course");
    if (required > people.length) list.push(`Add ${required - people.length} more co-booker${required - people.length > 1 ? "s" : ""}`);
    if (people.length > required && options) list.push(`Remove ${people.length - required} co-booker${people.length - required > 1 ? "s" : ""}`);
    return list;
  }, [purpose, options, useType, needsCourse, courseCode, required, people.length]);

  const book = useMutation({
    mutationFn: () => api.book(draftRef.current, true),
    onSuccess: (reply) => {
      setOutcome(reply);
      if (reply.booked) onBooked();
      refresh();
      if (!reply.booked) return setStep("form");
      setStep("done");
      remember(draft.purpose ?? "", people);
      const used = options?.use_types.find((u) => u.id === useType);
      if (used) setLastUseType(used.name);
    },
    onError: (error) => {
      setStep("form");
      refresh();
      if (error instanceof ApiError && error.code === "session") void client.invalidateQueries({ queryKey: ["session"] });
    },
  });

  // A failed confirm describes the draft that was sent; once it changes, the dry run speaks for it instead.
  const resetBook = book.reset;
  useEffect(() => {
    resetBook();
    setOutcome((o) => (o && !o.booked ? null : o));
  }, [draftKey, resetBook]);
  // FBS's refusal at the last step reads like the dry run's, so it is explained the same way.
  const rejected = outcome && !outcome.booked && outcome.status === "rejected"
    ? new ApiError(`FBS would not allow this slot: ${(outcome.errors?.length ? outcome.errors : [outcome.message ?? ""]).join(" ")}`, "fbs", 200)
    : undefined;
  const failure = book.error ?? rejected ?? (preview.isError ? preview.error : undefined);

  // Cancelling follows the same rule as booking: look up what FBS would do first, then confirm.
  const undoIds = async () => {
    const refs = new Set((outcome?.bookings ?? []).map((b) => b.reference));
    const mine = (await api.bookings()).bookings.filter((b) => refs.has(b.reference));
    if (mine.length === 0) throw new Error("Could not find the booking to cancel. Open My bookings to cancel it there.");
    return mine.map((b) => b.booking_id);
  };
  const undoPreview = useMutation({ mutationFn: async () => api.cancel(await undoIds(), "Booked by mistake") });
  const undo = useMutation({
    mutationFn: async () => api.cancel(await undoIds(), "Booked by mistake", true),
    onSuccess: (reply) => {
      refresh();
      if (reply["cancelled"] === true) {
        toast({ tone: "ok", text: "Booking cancelled." });
        onClose();
      } else {
        toast({ tone: "danger", text: "FBS did not confirm the cancellation. Check My bookings." });
      }
    },
  });
  const undoFees = ((undoPreview.data?.["cancellation_fees"] as { name: string }[] | undefined) ?? [])
    .map((f) => Number(f.name))
    .filter((n) => Number.isFinite(n) && n > 0);

  const extraField = (field: "bookingUsage" | "courseCode", label: string, choices: { id: string; name: string }[], empty: string, hint?: string) => (
    <Select
      key={field}
      label={label}
      hint={hint}
      value={fields[field]}
      onChange={(value) => onFields({ [field]: value })}
      options={[{ value: "", label: empty }, ...choices.map((c) => ({ value: c.id, label: c.name }))]}
    />
  );

  const move = (nextFrom: number, nextTo: number) => onChange({ ...selection, from: nextFrom, to: nextTo });
  const when = `${friendlyDate(date, today)}, ${indexToTime(from)} to ${indexToTime(to)}`;

  let body: React.ReactNode;
  if (step === "done" && outcome) {
    const booking = outcome.bookings?.[0];
    const waiting = /pending|approval/i.test(booking?.state ?? "");
    body = (
      <div className="flex flex-col gap-4">
        <div className="rise flex flex-col items-center gap-2 rounded-panel bg-ok-soft px-4 py-6 text-center text-ok">
          <CircleCheck className="size-10" aria-hidden />
          <h3 className="text-lg font-semibold" role="status">
            {waiting ? "Sent for approval" : "Booked"}
          </h3>
          {waiting && <p className="text-[13px]">FBS will confirm once the approver accepts it.</p>}
        </div>
        <dl className="divide-y divide-line rounded-control border border-line px-3">
          <Row icon={<CalendarCheck className="size-4" />} label="Room and time">
            {roomName}
            <br />
            {longDate(date)}, {indexToTime(from)} to {indexToTime(to)}
          </Row>
          {booking?.reference && (
            <Row icon={<ShieldCheck className="size-4" />} label="Reference">
              {booking.reference}
            </Row>
          )}
          {booking?.fee && Number(booking.fee) > 0 && (
            <Row icon={<Coins className="size-4" />} label="Charged">
              {feeText(booking.fee, session.data)}
            </Row>
          )}
        </dl>
        {outcome.note && <Notice tone="warn">{outcome.note}</Notice>}
        {undo.isError && <Notice tone="danger">{undo.error.message}</Notice>}
        <div className="flex flex-col gap-2">
          <Button variant="primary" size="lg" onClick={onClose} data-autofocus>
            Done
          </Button>
          <a href={linkFor("bookings")} className="flex h-10 items-center justify-center rounded-control border border-line-strong font-medium hover:bg-surface-2">
            View my bookings
          </a>
          {booking?.reference && !undoPreview.isSuccess && (
            <Button variant="ghost" busy={undoPreview.isPending} onClick={() => undoPreview.mutate()}>
              Booked by mistake? Cancel it
            </Button>
          )}
          {undoPreview.isError && <Notice tone="danger">{undoPreview.error.message}</Notice>}
          {undoPreview.isSuccess && (
            <Notice tone="warn" title="Cancel this booking?">
              <p>
                {roomName}, {indexToTime(from)} to {indexToTime(to)}.{" "}
                {undoFees.length ? `FBS charges a cancellation fee of ${feesText(undoFees, session.data, " + ")}.` : "FBS lists no cancellation fee."}
              </p>
              <div className="mt-2 flex gap-2">
                <Button size="sm" variant="danger" busy={undo.isPending} onClick={() => undo.mutate()}>
                  Cancel booking
                </Button>
                <Button size="sm" disabled={undo.isPending} onClick={() => undoPreview.reset()}>
                  Keep booking
                </Button>
              </div>
            </Notice>
          )}
        </div>
      </div>
    );
  } else if (step === "review") {
    body = (
      <div className="flex flex-col gap-4">
        <Button variant="ghost" size="sm" className="self-start" icon={<ArrowLeft className="size-4" />} onClick={() => setStep("form")}>
          Back to edit
        </Button>
        <div>
          <h3 className="text-base font-semibold">Check before you book</h3>
          <p className="text-[13px] text-ink-2">Nothing has been sent to FBS yet.</p>
        </div>
        <dl className="divide-y divide-line rounded-control border border-line px-3">
          <Row icon={<CalendarCheck className="size-4" />} label="Room">
            {roomName}
          </Row>
          <Row icon={<Clock className="size-4" />} label="When">
            {longDate(date)}
            <br />
            {indexToTime(from)} to {indexToTime(to)} ({durationLabel(to - from)})
          </Row>
          <Row icon={<Check className="size-4" />} label="Purpose and use type">
            {purpose.trim()}
            <br />
            <span className="font-normal text-ink-2">{line?.use_type}</span>
          </Row>
          {people.length > 0 && (
            <Row icon={<Users className="size-4" />} label="Co-bookers">
              {people.map(personName).join(", ")}
            </Row>
          )}
          <Row icon={<Coins className="size-4" />} label="Cost">
            {Number.isFinite(fee) && fee > 0 ? feeText(line?.fee, session.data) : "No charge"}
            {Number.isFinite(fee) && fee > 0 && Number.isFinite(credits) && (
              <span className="font-normal text-ink-2"> · {(credits - fee).toFixed(2)} left after this</span>
            )}
          </Row>
        </dl>
        {options?.needs_approval && <Notice tone="warn">This room needs approval. It is not yours until the approver accepts the request.</Notice>}
        {people.length > 0 && <Notice>Your co-bookers get a request in FBS and may need to accept it.</Notice>}
        <TermsDeclaration accepted={accepted} onChange={setAccepted} />
        <Button variant="primary" size="lg" disabled={!accepted} busy={book.isPending} onClick={() => book.mutate()}>
          {options?.needs_approval ? "Send booking request" : "Confirm booking"}
        </Button>
        {!accepted && <p className="-mt-2 text-center text-xs text-ink-3">To confirm: accept the terms of use.</p>}
      </div>
    );
  } else {
    body = (
      <div className="flex flex-col gap-4">
        <div className="flex gap-2">
          <Stepper label="Start" value={indexToTime(from)} canDown={from > bounds.from} canUp={from < to - 1} onDown={() => move(from - 1, to)} onUp={() => move(from + 1, to)} />
          <Stepper label="End" value={indexToTime(to)} canDown={to > from + 1} canUp={to < bounds.to} onDown={() => move(from, to - 1)} onUp={() => move(from, to + 1)} />
        </div>
        <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Length">
          {QUICK.map((n) => (
            <Chip key={n} on={to - from === n} disabled={from + n > bounds.to} onClick={() => move(from, from + n)} className="disabled:opacity-40">
              {durationLabel(n)}
            </Chip>
          ))}
          <span className="text-xs text-ink-3">Free until {indexToTime(bounds.to)}</span>
        </div>

        {outcome && !outcome.booked && !rejected && (
          <Notice tone="danger" title="FBS did not confirm this booking">
            {[...(outcome.errors ?? []), outcome.message].filter(Boolean).join(" ")}{" "}
            <a className="font-semibold underline" href={linkFor("bookings")}>
              Check My bookings
            </a>
          </Notice>
        )}
        {failure && (
          <SlotProblem
            error={failure}
            during={failure === preview.error ? "check" : "confirm"}
            picked={to - from}
            usage={(() => {
              const u = typeUsage(mine.data?.bookings ?? [], roomName, date);
              return { label: u.type?.label, slots: u.slots, count: u.count };
            })()}
            onShorten={(slots) => move(from, from + slots)}
            onRetry={() => {
              book.reset();
              setOutcome(null);
              refresh();
              void preview.refetch();
            }}
          />
        )}

        {clash && !clash.co_booker && (
          <Notice tone="warn" title="You already have a booking at this time">
            {clash.facility}, {clash.start} to {clash.end}. You can still book this one too.
          </Notice>
        )}
        {clash?.co_booker && (
          <Notice tone="warn" title="You're a co-booker at this time">
            {clash.booked_by || "Someone else"} booked {clash.facility}, {clash.start} to {clash.end}, and added you. It
            doesn't count toward your limits. You can still book this one.
          </Notice>
        )}

        <Input label="Purpose" value={purpose} maxLength={200} onChange={(e) => onFields({ purpose: e.target.value })} placeholder="e.g. Project discussion" />
        {!purpose && recentPurposes.length > 0 && (
          <div className="-mt-2 flex flex-wrap gap-1.5">
            {recentPurposes.map((p) => (
              <Button key={p} variant="secondary" size="sm" className="max-w-full rounded-full" onClick={() => onFields({ purpose: p })}>
                <span className="max-w-56 truncate">{p}</span>
              </Button>
            ))}
          </div>
        )}

        {(!options || options.use_types.length > 0) && (
          <Select
            label="Use type"
            value={useType}
            disabled={!options}
            onChange={(useType) => onFields({ useType })}
            options={[{ value: "", label: options ? "Choose one" : "Loading…" }, ...(options?.use_types ?? []).map((u) => ({ value: u.id, label: u.name }))]}
          />
        )}

        {needsCourse && options && extraField("courseCode", "Course", options.course_codes, "Choose one")}
        {options && options.booking_usages.length > 0 && extraField("bookingUsage", "Booking usage", options.booking_usages, "None", "Optional")}

        {(required > 0 || people.length > 0) && (
          <CoBookerPicker
            key={`${roomId}|${date}`}
            slot={{ spaceId: roomId, date, start: draft.start, end: draft.end }}
            useType={useType}
            required={required}
            people={people}
            onChange={(people) => onFields({ people })}
            recent={recentPeople}
          />
        )}

        <Checkbox label="Email me a calendar invite" checked={invite} onChange={(invite) => onFields({ invite })} />
      </div>
    );
  }

  return (
    <PanelShell
      mode={mode}
      label="Booking"
      data-tour="booking"
      data-done={step === "done" ? "" : undefined}
      onClose={onClose}
      header={
        <>
          <p className="text-xs font-medium text-ink-3">{step === "done" ? "Booking" : "New booking"}</p>
          <h2 className="truncate text-base font-semibold" title={roomName}>
            {roomName}
          </h2>
          <p className="text-[13px] text-ink-2" aria-live="polite">
            {when} · {durationLabel(to - from)}
          </p>
          {place && (
            <a
              href={linkFor("map", { floor: place.floor.id, room: place.space.id })}
              className="inline-flex min-h-8 items-center gap-1.5 rounded text-[13px] font-medium text-brand hover:underline active:underline"
            >
              <MapPin className="size-4" aria-hidden />
              View on map
            </a>
          )}
        </>
      }
      footer={step === "form" && (
        <>
          <div className="flex items-center justify-between text-[13px]">
            <span className="text-ink-2">Cost</span>
            <span className="font-semibold" aria-live="polite">
              {!settled && !preview.isError ? "Checking…" : !line ? "–" : Number(line.fee) > 0 ? feeText(line.fee, session.data) : "No charge"}
            </span>
          </div>
          {short && <Notice tone="danger">You have {creditText(session.data?.credits)} credits, which is not enough for this booking. Try a shorter time.</Notice>}
          {options?.needs_approval && <p className="text-xs text-pending-ink">This room needs approval before it is confirmed.</p>}
          <Button variant="primary" size="lg" disabled={!ready || short} busy={missing.length === 0 && !settled && !preview.isError} onClick={() => setStep("review")}>
            Review booking
          </Button>
          {missing.length > 0 && <p className="text-center text-xs text-ink-3">To continue: {missing.join(", ").toLowerCase()}.</p>}
        </>
      )}
    >
      {body}
    </PanelShell>
  );
}
