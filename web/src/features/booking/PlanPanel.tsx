import { useMutation, useQueries, useQueryClient } from "@tanstack/react-query";
import clsx from "clsx";
import { ArrowLeft, Check, CircleAlert, CircleCheck, Coins, Users, X } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { api, ApiError, type BookingDraft, type BookingReply, type CoBooker } from "../../lib/api";
import { credits as creditText } from "../../lib/format";
import { useDebounced, useRefreshAfterChange, useSession } from "../../lib/hooks";
import { linkFor } from "../../lib/route";
import { useStored } from "../../lib/store";
import { durationLabel, friendlyDate, indexToTime, longDate } from "../../lib/time";
import { Button, IconButton, Input, Notice, Select } from "../../ui/kit";
import type { Leg } from "../board/model";
import { Row } from "./BookingPanel";
import { useBookingRecents } from "./BookingRecents";
import { CoBookerPicker, personKey, personName } from "./CoBookerPicker";
import { TermsDeclaration } from "./Terms";

interface LegResult {
  leg: Leg;
  reply?: BookingReply;
  error?: string;
  /** The booking was sent and no clear answer came back, so FBS may have made it. */
  unsure?: boolean;
}

/** FBS may have booked this room: never say it was not booked, and never offer to book its time again. */
const unconfirmed = (r: LegResult | undefined) =>
  !!r && !r.reply?.booked && (r.unsure === true || (!r.error && r.reply?.status !== "rejected"));

export interface PlanPanelProps {
  /** Back-to-back bookings in different rooms that together cover the time wanted. */
  legs: Leg[];
  date: string;
  today: string;
  /** Called as soon as FBS accepts the first booking, before the schedule refreshes. */
  onBooked: () => void;
  onClose: () => void;
  /** Look for another room for a leg that could not be booked. */
  onFindRoom: (leg: Leg) => void;
}

/**
 * Books a long stretch as a chain of rooms. FBS has no such thing, so each
 * room is its own booking: the details are typed once, FBS is asked for a dry
 * run of every room, and after one confirm they are sent one at a time. If one
 * is refused the rest are not sent, and the panel says exactly what was booked.
 */
export function PlanPanel({ legs, date, today, onBooked, onClose, onFindRoom }: PlanPanelProps) {
  const client = useQueryClient();
  const refresh = useRefreshAfterChange();
  const session = useSession();
  const first = legs[0]!;
  const last = legs.at(-1)!;

  const [purpose, setPurpose] = useState("");
  const [useType, setUseType] = useState("");
  const [people, setPeople] = useState<CoBooker[]>([]);
  const [step, setStep] = useState<"form" | "review" | "done">("form");
  const [results, setResults] = useState<LegResult[]>([]);
  const [accepted, setAccepted] = useState(false);

  const { recentPurposes, recentPeople, remember } = useBookingRecents();
  const [lastUseType, setLastUseType] = useStored("fbs.lastUseType", "");

  const draftFor = (leg: Leg): BookingDraft => ({
    spaceId: leg.roomId,
    date,
    start: indexToTime(leg.from),
    end: indexToTime(leg.to),
    purpose: purpose.trim(),
    useType,
    coBookers: people.map(personKey),
  });
  const draftRef = useRef(draftFor);
  draftRef.current = draftFor;

  // The dry runs only depend on the purpose being present, not on each letter typed.
  const draftKey = JSON.stringify([date, legs, useType, people.map((p) => p.id), purpose.trim() !== ""]);
  const previewKey = useDebounced(draftKey, 350);
  const previews = useQueries({
    queries: legs.map((leg) => ({
      queryKey: ["preview", "plan", leg.roomId, leg.from, leg.to, previewKey],
      queryFn: () => api.book(draftRef.current(leg)),
      enabled: step !== "done",
      placeholderData: (prev: BookingReply | undefined) => prev,
      staleTime: 0,
      gcTime: 0,
      retry: false,
    })),
  });
  const settled = previewKey === draftKey && previews.every((p) => !p.isFetching);
  const ready = settled && previews.every((p) => !p.isError && p.data?.status === "preview");
  const options = previews[0]?.data?.options;
  const required = Math.max(0, ...previews.map((p) => p.data?.options?.co_bookers_required ?? 0));
  const fees = previews.map((p) => (p.isError ? NaN : Number(p.data?.would_book?.[0]?.fee)));
  const total = fees.every(Number.isFinite) ? fees.reduce((sum, fee) => sum + fee, 0) : NaN;
  // An empty balance means FBS did not report one, not that it is zero.
  const credits = session.data?.credits ? Number(session.data.credits) : NaN;
  const short = Number.isFinite(total) && Number.isFinite(credits) && total > credits;
  const needsApproval = previews.some((p) => p.data?.options?.needs_approval);

  useEffect(() => {
    if (useType || !options) return;
    const remembered = options.use_types.find((u) => u.name === lastUseType);
    const only = options.use_types.length === 1 ? options.use_types[0] : undefined;
    if (remembered ?? only) setUseType((remembered ?? only)!.id);
  }, [options, useType, lastUseType]);

  const missing = useMemo(() => {
    const list: string[] = [];
    if (!purpose.trim()) list.push("Add a purpose");
    if (options && options.use_types.length > 0 && !useType) list.push("Choose a use type");
    if (required > people.length) list.push(`Add ${required - people.length} more co-booker${required - people.length > 1 ? "s" : ""}`);
    if (people.length > required && options) list.push(`Remove ${people.length - required} co-booker${people.length - required > 1 ? "s" : ""}`);
    return list;
  }, [purpose, options, useType, required, people.length]);

  /** Why a room cannot go ahead as typed, once the shared details are filled in. */
  const blocker = (i: number): string | undefined => {
    const p = previews[i]!;
    if (p.isError) return p.error.message;
    if (!settled || missing.length > 0 || !p.data || p.data.status === "preview") return undefined;
    return [...(p.data.errors ?? []), ...(p.data.missing ?? []), p.data.message].filter(Boolean).join(" ") || "FBS needs more details for this room.";
  };

  const book = useMutation({
    // One room at a time, stopping at the first one FBS does not accept. Nothing is sent twice. Every room gets the
    // draft that was reviewed, fixed when confirm was pressed, not whatever the form holds by the time its turn comes.
    mutationFn: async (sends: { leg: Leg; draft: BookingDraft }[]) => {
      const done: LegResult[] = [];
      for (const { leg, draft } of sends) {
        try {
          const reply = await api.book(draft, true);
          done.push({ leg, reply });
          if (!reply.booked) break;
          onBooked();
        } catch (error) {
          if (error instanceof ApiError && error.code === "session") void client.invalidateQueries({ queryKey: ["session"] });
          done.push({
            leg,
            error: error instanceof Error ? error.message : "The booking did not go through.",
            unsure: error instanceof ApiError && error.writeSent,
          });
          break;
        }
      }
      return done;
    },
    onSuccess: (done) => {
      setResults(done);
      refresh();
      // Only a first room that surely failed goes back to the form; one FBS may have booked must not be one tap from being sent again.
      if (!done[0]?.reply?.booked && !unconfirmed(done[0])) return setStep("form");
      setStep("done");
      if (!done[0]?.reply?.booked) return;
      remember(purpose, people);
      const used = options?.use_types.find((u) => u.id === useType);
      if (used) setLastUseType(used.name);
    },
  });

  const when = `${friendlyDate(date, today)}, ${indexToTime(first.from)} to ${indexToTime(last.to)}`;
  const legTime = (leg: Leg) => `${indexToTime(leg.from)} to ${indexToTime(leg.to)}`;
  const feeText = (fee: number) => (Number.isFinite(fee) ? (fee > 0 ? `${fee.toFixed(2)} credits` : "No charge") : "–");

  const legList = (
    <ol className="flex flex-col gap-2" aria-label="Rooms in this booking">
      {legs.map((leg, i) => {
        const problem = step === "done" ? undefined : blocker(i);
        return (
          <li key={leg.roomId + leg.from} className={clsx("rounded-control border px-3 py-2.5", problem ? "border-danger" : "border-line")}>
            <div className="flex items-start gap-3">
              <span className="mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full bg-brand-soft text-xs font-semibold text-brand" aria-hidden>
                {i + 1}
              </span>
              <div className="min-w-0 flex-1">
                <p className="font-medium break-words">{leg.roomName}</p>
                <p className="text-[13px] text-ink-2">
                  {legTime(leg)} · {durationLabel(leg.to - leg.from)}
                </p>
              </div>
              <span className="shrink-0 text-[13px] text-ink-2">{!settled && !previews[i]!.isError ? "Checking…" : feeText(fees[i]!)}</span>
            </div>
            {problem && (
              <p className="mt-1.5 text-[13px] text-danger" role="alert">
                {problem}
              </p>
            )}
          </li>
        );
      })}
    </ol>
  );

  let body: React.ReactNode;
  if (step === "done") {
    const bookedCount = results.filter((r) => r.reply?.booked).length;
    const all = bookedCount === legs.length;
    const waiting = results.some((r) => /pending|approval/i.test(r.reply?.bookings?.[0]?.state ?? ""));
    const stopped = legs.slice(bookedCount);
    const unsureLeg = results.find(unconfirmed)?.leg;
    body = (
      <div className="flex flex-col gap-4">
        <div className={clsx("rise flex flex-col items-center gap-2 rounded-panel px-4 py-6 text-center", all ? "bg-ok-soft text-ok" : "bg-warn-soft text-pending-ink")}>
          {all ? <CircleCheck className="size-10" aria-hidden /> : <CircleAlert className="size-10" aria-hidden />}
          <h3 className="text-lg font-semibold" role="status">
            {all
              ? waiting ? "Sent for approval" : `Booked, ${legs.length} rooms`
              : unsureLeg ? "FBS did not confirm every room" : `Booked ${bookedCount} of ${legs.length} rooms`}
          </h3>
          <p className="text-[13px]">
            {all
              ? `You have ${indexToTime(first.from)} to ${indexToTime(last.to)} covered. Each room is a separate booking in FBS.`
              : unsureLeg
                ? `FBS may or may not have booked ${unsureLeg.roomName}, ${legTime(unsureLeg)}. Check My bookings before booking that time again.`
                : `${indexToTime(stopped[0]!.from)} to ${indexToTime(last.to)} is not booked. What was booked stays yours.`}
          </p>
        </div>
        <ol className="flex flex-col gap-2" aria-label="What happened to each room">
          {legs.map((leg, i) => {
            const result = results[i];
            const booking = result?.reply?.bookings?.[0];
            const ok = result?.reply?.booked === true;
            const unsure = unconfirmed(result);
            return (
              <li key={leg.roomId + leg.from} className={clsx("rounded-control border px-3 py-2.5", ok ? "border-line" : "border-danger")}>
                <p className="font-medium break-words">{leg.roomName}</p>
                <p className="text-[13px] text-ink-2">
                  {legTime(leg)} · {durationLabel(leg.to - leg.from)}
                </p>
                <p className={clsx("mt-1 text-[13px] font-medium", ok ? "text-ok" : "text-danger")}>
                  {ok
                    ? `Booked${booking?.reference ? ` · ${booking.reference}` : ""}${booking?.fee && Number(booking.fee) > 0 ? ` · ${creditText(booking.fee)} credits` : ""}`
                    : !result
                      ? "Not sent, because the room before it was not confirmed."
                      : unsure
                        ? "FBS did not confirm this one. Check My bookings before trying again."
                        : `Not booked. ${[...(result.reply?.errors ?? []), result.reply?.message, result.error].filter(Boolean).join(" ")}`}
                </p>
                {!ok && !unsure && (
                  <Button size="sm" className="mt-2" onClick={() => onFindRoom(leg)}>
                    Find another room for {legTime(leg)}
                  </Button>
                )}
              </li>
            );
          })}
        </ol>
        <div className="flex flex-col gap-2">
          <Button variant="primary" size="lg" onClick={onClose} data-autofocus>
            Done
          </Button>
          <a href={linkFor("bookings")} className="flex h-10 items-center justify-center rounded-control border border-line-strong font-medium hover:bg-surface-2">
            View my bookings
          </a>
          <p className="text-center text-xs text-ink-3">To cancel any of these, open My bookings.</p>
        </div>
      </div>
    );
  } else if (step === "review") {
    body = (
      <div className="flex flex-col gap-4">
        <Button variant="ghost" size="sm" className="self-start" icon={<ArrowLeft className="size-4" />} disabled={book.isPending} onClick={() => setStep("form")}>
          Back to edit
        </Button>
        <div>
          <h3 className="text-base font-semibold">Check before you book</h3>
          <p className="text-[13px] text-ink-2">Nothing has been sent to FBS yet. This makes {legs.length} separate bookings on {longDate(date)}.</p>
        </div>
        {legList}
        <dl className="divide-y divide-line rounded-control border border-line px-3">
          <Row icon={<Check className="size-4" />} label="Purpose and use type">
            {purpose.trim()}
            <br />
            <span className="font-normal text-ink-2">{previews[0]?.data?.would_book?.[0]?.use_type}</span>
          </Row>
          {people.length > 0 && (
            <Row icon={<Users className="size-4" />} label="Co-bookers, for every room">
              {people.map(personName).join(", ")}
            </Row>
          )}
          <Row icon={<Coins className="size-4" />} label="Total cost">
            {feeText(total)}
            {total > 0 && Number.isFinite(credits) && <span className="font-normal text-ink-2"> · {(credits - total).toFixed(2)} left after this</span>}
          </Row>
        </dl>
        {needsApproval && <Notice tone="warn">At least one room needs approval. It is not yours until the approver accepts the request.</Notice>}
        <Notice>The rooms are booked one after the other. If FBS refuses one, the rest are not sent and you are told which ones went through.</Notice>
        <TermsDeclaration accepted={accepted} onChange={setAccepted} />
        <Button variant="primary" size="lg" disabled={!accepted} busy={book.isPending} onClick={() => book.mutate(legs.map((leg) => ({ leg, draft: draftFor(leg) })))}>
          {needsApproval ? `Send ${legs.length} booking requests` : `Confirm ${legs.length} bookings`}
        </Button>
        {!accepted && <p className="-mt-2 text-center text-xs text-ink-3">To confirm: accept the terms of use.</p>}
      </div>
    );
  } else {
    const failed = results[0];
    body = (
      <div className="flex flex-col gap-4">
        <p className="text-[13px] text-ink-2">No single room is free for the whole time, so this moves you between rooms with no gap.</p>
        {legList}
        {failed && (
          <Notice tone="danger" title={unconfirmed(failed) ? "FBS did not confirm the first room" : "Nothing was booked"}>
            {[...(failed.reply?.errors ?? []), failed.reply?.message, failed.error].filter(Boolean).join(" ")}{" "}
            {unconfirmed(failed) && (
              <a className="font-semibold underline" href={linkFor("bookings")}>
                Check My bookings
              </a>
            )}
          </Notice>
        )}
        <Input label="Purpose" hint="Shown on every booking" value={purpose} maxLength={200} onChange={(e) => setPurpose(e.target.value)} placeholder="e.g. Project discussion" />
        {!purpose && recentPurposes.length > 0 && (
          <div className="-mt-2 flex flex-wrap gap-1.5">
            {recentPurposes.map((p) => (
              <Button key={p} variant="secondary" size="sm" className="max-w-full rounded-full" onClick={() => setPurpose(p)}>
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
            onChange={setUseType}
            options={[{ value: "", label: options ? "Choose one" : "Loading…" }, ...(options?.use_types ?? []).map((u) => ({ value: u.id, label: u.name }))]}
          />
        )}
        {(required > 0 || people.length > 0) && (
          <CoBookerPicker
            slot={{ spaceId: first.roomId, date, start: indexToTime(first.from), end: indexToTime(first.to) }}
            useType={useType}
            required={required}
            people={people}
            onChange={setPeople}
            recent={recentPeople}
          />
        )}
      </div>
    );
  }

  return (
    <aside
      aria-label="Booking across rooms"
      onKeyDown={(e) => e.key === "Escape" && onClose()}
      className={clsx(
        "sheet z-40 flex flex-col border-line bg-surface",
        "fixed inset-x-0 bottom-0 max-h-[88dvh] rounded-t-surface border-t pb-[env(safe-area-inset-bottom)] shadow-pop",
        "lg:static lg:max-h-none lg:w-[380px] lg:shrink-0 lg:rounded-none lg:border-t-0 lg:border-l lg:pb-0 lg:shadow-none",
      )}
    >
      <header className="flex items-start gap-3 border-b border-line px-4 py-3">
        <div className="min-w-0 flex-1">
          <p className="text-xs font-medium text-ink-3">{step === "done" ? "Bookings" : "New booking"}</p>
          <h2 className="text-base font-semibold">{legs.length} rooms, back to back</h2>
          <p className="text-[13px] text-ink-2">
            {when} · {durationLabel(last.to - first.from)}
          </p>
        </div>
        <IconButton label="Close booking panel (Esc)" onClick={onClose}>
          <X className="size-4" />
        </IconButton>
      </header>
      <div className="scroll-thin min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 py-4">{body}</div>
      {step === "form" && (
        <footer className="flex flex-col gap-2 border-t border-line px-4 py-3">
          <div className="flex items-center justify-between text-[13px]">
            <span className="text-ink-2">Total cost</span>
            <span className="font-semibold" aria-live="polite">
              {!settled && !previews.some((p) => p.isError) ? "Checking…" : feeText(total)}
            </span>
          </div>
          {short && <Notice tone="danger">You have {creditText(session.data?.credits)} credits, which is not enough for all {legs.length} rooms. Try a shorter time.</Notice>}
          <Button variant="primary" size="lg" disabled={!ready || short} busy={missing.length === 0 && !settled && !previews.some((p) => p.isError)} onClick={() => setStep("review")}>
            Review {legs.length} bookings
          </Button>
          {missing.length > 0 && <p className="text-center text-xs text-ink-3">To continue: {missing.join(", ").toLowerCase()}.</p>}
        </footer>
      )}
    </aside>
  );
}
