import { useQuery } from "@tanstack/react-query";
import { Check, CircleCheck, Inbox, RefreshCw, X } from "lucide-react";
import { useMemo, useState } from "react";
import { api, ApiError, keys, type Task } from "../../lib/api";
import { useCloseRef, useDebounced, useRefreshAfterChange } from "../../lib/hooks";
import { useParams } from "../../lib/route";
import { friendlyDate, sgtNow } from "../../lib/time";
import { Button, Dialog, EmptyState, Notice, SearchField, Spinner, Textarea, useToast } from "../../ui/kit";

/** Read a task field defensively: FBS record shapes are only partly known. */
const text = (task: Task, key: string): string => {
  const value = task[key];
  if (value === null || value === undefined) return "";
  if (typeof value === "object") return "";
  return String(value).trim();
};

/** The first of several possible field names that has a value. */
const first = (task: Task, ...keys: string[]): string => {
  for (const key of keys) {
    const value = text(task, key);
    if (value) return value;
  }
  return "";
};

/** The day part of FBS date text, which can be "2026-11-20" or "2026-11-20 00:00:00". */
const day = (raw: string): string => raw.match(/^\d{4}-\d{2}-\d{2}/)?.[0] ?? "";

/** What a person needs to decide on a request, out of the many fields FBS sends. */
function describe(task: Task) {
  const today = sgtNow().today;
  const listed = (task["SpaceNames"] as { List?: unknown[] } | undefined)?.List;
  const space =
    first(task, "SpaceName") ||
    (Array.isArray(listed) ? listed.filter((v) => typeof v === "string" && v.trim()).join(", ") : "");
  const from = day(first(task, "Date", "DateText", "StartDate"));
  const to = day(first(task, "EndDate"));
  const start = text(task, "StartTime");
  const end = text(task, "EndTime");
  const date = from
    ? to && to !== from
      ? `${friendlyDate(from, today)} to ${friendlyDate(to, today)}`
      : friendlyDate(from, today)
    : "";
  const status = text(task, "Status");
  return {
    space,
    place: [first(task, "BuildingName"), first(task, "FloorName")].filter(Boolean).join(" · "),
    date,
    time: start && end ? `${start} to ${end}` : start || end,
    by: text(task, "RequestedBy").replace(/\s*<.*$/, ""),
    purpose: text(task, "Purpose"),
    reference: text(task, "ReferenceNo"),
    // Everything here is waiting for an answer, so only an unusual status is worth saying.
    status: /^pending/i.test(status) ? "" : status,
  };
}

function TaskCard({ task, onRespond }: { task: Task; onRespond: (task: Task, action: "confirm" | "reject") => void }) {
  const { space, place, date, time, by, purpose, reference, status } = describe(task);

  return (
    <article className="flex flex-col gap-3 rounded-panel border border-line bg-surface p-4">
      <div className="min-w-0">
        <h2 className="text-base font-semibold">{space || "Booking request"}</h2>
        {place && <p className="text-[13px] text-ink-2">{place}</p>}
        {(date || time) && <p className="mt-1 font-medium">{[date, time].filter(Boolean).join(", ")}</p>}
        {purpose && <p className="mt-0.5 text-ink-2">{purpose}</p>}
        <p className="mt-2 text-[13px] text-ink-2">
          Asked by <span className="font-medium text-ink">{by || "someone"}</span>
          {reference && ` · Ref ${reference}`}
          {status && ` · ${status}`}
        </p>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <Button variant="primary" size="sm" icon={<Check className="size-3.5" />} onClick={() => onRespond(task, "confirm")}>
          Accept
        </Button>
        <Button size="sm" icon={<X className="size-3.5" />} onClick={() => onRespond(task, "reject")}>
          Decline
        </Button>
      </div>
    </article>
  );
}

function RespondDialog({
  task,
  action,
  onClose,
}: {
  task: Task;
  action: "confirm" | "reject";
  onClose: () => void;
}) {
  const toast = useToast();
  const refresh = useRefreshAfterChange();
  const [comments, setComments] = useState("");
  // "unsure": the answer was sent but FBS did not say whether it arrived, so it is never offered again.
  const [phase, setPhase] = useState<"preview" | "sending" | "done" | "unsure">("preview");
  const [error, setError] = useState<string | null>(null);
  const accept = action === "confirm";

  // The dry run includes the comment, so what is reviewed is exactly what gets sent.
  const reviewed = useDebounced(comments, 400);
  const preview = useQuery({
    queryKey: ["task-preview", String(task.ActivityID), action, reviewed],
    queryFn: () => api.respondToTask(String(task.ActivityID), action, reviewed, false),
    placeholderData: (prev) => prev,
    retry: false,
  });
  const upToDate = preview.isSuccess && !preview.isFetching && reviewed === comments;

  const send = async () => {
    setPhase("sending");
    setError(null);
    try {
      await api.respondToTask(String(task.ActivityID), action, reviewed, true);
      setPhase("done");
      refresh();
      toast({ tone: "ok", text: accept ? "Request accepted." : "Request declined." });
    } catch (err) {
      const sent = err instanceof ApiError && err.writeSent;
      setError(
        // A lapsed sign-in keeps its own message, which says to sign in again.
        err instanceof ApiError && err.writeSent && err.code !== "session"
          ? "FBS did not say whether your answer arrived. Close this and check Requests: if the request is gone, it went through."
          : err instanceof Error
            ? err.message
            : "Your answer could not be sent. Try again.",
      );
      setPhase(sent ? "unsure" : "preview");
      if (sent) refresh();
    }
  };

  // While FBS is saving the answer, the dialog stays open: closing it would hide the outcome.
  const close = useCloseRef(() => {
    if (phase !== "sending") onClose();
  });
  const answered = phase === "done" || phase === "unsure";

  const { space, place, date, time, by } = describe(task);

  return (
    <Dialog
      title={accept ? "Accept request" : "Decline request"}
      onClose={close}
      footer={
        answered ? (
          <Button variant="primary" onClick={close}>
            {phase === "done" ? "Done" : "Close"}
          </Button>
        ) : (
          <>
            <Button disabled={phase === "sending"} onClick={close}>
              Close
            </Button>
            <Button
              variant={accept ? "primary" : "danger"}
              busy={phase === "sending"}
              disabled={!upToDate}
              icon={accept ? <Check className="size-4" /> : <X className="size-4" />}
              onClick={() => void send()}
            >
              {accept ? "Accept request" : "Decline request"}
            </Button>
          </>
        )
      }
    >
      <div className="flex flex-col gap-4">
        {phase === "done" && (
          <div className="rise flex flex-col items-center gap-2 rounded-panel bg-ok-soft px-4 py-6 text-center text-ok">
            <CircleCheck className="size-10" aria-hidden />
            <h3 className="text-lg font-semibold" role="status">
              {accept ? "Request accepted" : "Request declined"}
            </h3>
          </div>
        )}
        <div className="rounded-control border border-line bg-surface-2 px-3 py-2.5">
          <p className="font-semibold">{space || "Booking request"}</p>
          {place && <p className="text-[13px] text-ink-2">{place}</p>}
          {(date || time) && <p className="mt-1 font-medium">{[date, time].filter(Boolean).join(", ")}</p>}
          <p className="mt-1 text-[13px] text-ink-2">
            Asked by <span className="font-medium text-ink">{by || "someone"}</span>
          </p>
        </div>
        {!answered && preview.isPending && <Spinner label="Checking what FBS will do…" />}
        {!answered && preview.isError && (
          <Notice
            tone="danger"
            title="Could not check this with FBS"
            action={
              <Button size="sm" busy={preview.isFetching} onClick={() => void preview.refetch()}>
                Try again
              </Button>
            }
          >
            {preview.error.message} Nothing has been sent.
          </Notice>
        )}
        {!answered && preview.data && (
          <Notice>Nothing has been sent yet. Your answer goes to FBS when you confirm below.</Notice>
        )}
        {!answered && (
          <Textarea
            label="Comment (optional)"
            hint="Sent to the requester"
            rows={2}
            value={comments}
            onChange={(e) => setComments(e.target.value)}
            placeholder={accept ? "e.g. Happy to co-book" : "e.g. Sorry, I can’t make it"}
          />
        )}
        {error && <Notice tone="danger">{error}</Notice>}
      </div>
    </Dialog>
  );
}

export function RequestsPage() {
  const [params, setParams] = useParams();
  const [search, setSearch] = useState(params["q"] ?? "");
  const debounced = useDebounced(search, 250);
  const query = useQuery({
    queryKey: keys.tasks(debounced),
    queryFn: () => api.tasks(debounced),
  });
  const [responding, setResponding] = useState<{ task: Task; action: "confirm" | "reject" } | null>(null);

  const setQuery = (value: string) => {
    setSearch(value);
    setParams({ q: value || undefined });
  };

  const tasks = useMemo(() => query.data?.tasks ?? [], [query.data]);

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-4 px-4 py-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold">Requests</h1>
          <p className="mt-0.5 text-ink-2">People asking you to confirm their bookings.</p>
        </div>
        <SearchField
          className="w-full sm:w-72"
          label="Search requests"
          hideLabel
          value={search}
          onChange={setQuery}
          placeholder="Search requests…"
        />
      </div>

      {query.isPending && (
        <div className="flex flex-col gap-3" aria-label="Loading requests">
          {[0, 1, 2].map((i) => (
            <div key={i} className="skeleton h-28 rounded-panel" />
          ))}
          <span className="sr-only">
            <Spinner label="Loading requests…" />
          </span>
        </div>
      )}

      {query.isError && (
        <Notice
          tone="danger"
          title="Could not load requests"
          action={
            <Button size="sm" icon={<RefreshCw className="size-3.5" />} busy={query.isFetching} onClick={() => void query.refetch()}>
              Try again
            </Button>
          }
        >
          {query.error.message}
        </Notice>
      )}

      {query.isSuccess && tasks.length === 0 && (
        <EmptyState
          icon={<Inbox className="size-6" />}
          title={debounced ? "No requests match" : "You're all caught up"}
        >
          {debounced ? `Nothing matched “${debounced}”.` : "When someone asks you to confirm a booking, it will show up here."}
        </EmptyState>
      )}

      <div className="flex flex-col gap-3">
        {tasks.map((task, i) => (
          <TaskCard key={String(task.ActivityID ?? i)} task={task} onRespond={(t, action) => setResponding({ task: t, action })} />
        ))}
      </div>

      {responding && <RespondDialog task={responding.task} action={responding.action} onClose={() => setResponding(null)} />}
    </div>
  );
}
