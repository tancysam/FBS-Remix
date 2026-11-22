import { useQuery } from "@tanstack/react-query";
import clsx from "clsx";
import { ChevronLeft, ChevronRight, Megaphone } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { api, keys, type Announcement } from "../../lib/api";
import { parseRichText, richPlainText, withoutTitle, type RichNode } from "../../lib/richText";
import { useStored } from "../../lib/store";
import { Button, Dialog, IconButton, Popover, useToast } from "../../ui/kit";
import { RichText } from "./RichText";

/**
 * SMU's notices from the FBS dashboard (a frozen period, a closure). FBS changes them a few times a term, so they
 * are read once in half an hour, after everything else. A failed read shows nothing: the board works without them.
 */
export function useAnnouncements(enabled: boolean): Announcement[] {
  const query = useQuery({
    queryKey: keys.announcements,
    queryFn: () => api.announcements(),
    enabled,
    staleTime: 30 * 60_000,
  });
  return enabled ? (query.data?.announcements ?? []) : [];
}

/** What an announcement is called: its title, or failing that the start of its text. */
export function announcementTitle(a: Announcement): string {
  if (a.title) return a.title;
  const text = richPlainText(parseRichText(a.body));
  return text.length > 80 ? `${text.slice(0, 79).trimEnd()}…` : text || "Announcement";
}

/** A notice's text without the copy of its title FBS puts at the top, parsed once per notice. */
const bodies = new WeakMap<Announcement, RichNode[]>();
function noticeBody(a: Announcement): RichNode[] {
  let nodes = bodies.get(a);
  if (!nodes) bodies.set(a, (nodes = withoutTitle(parseRichText(a.body), a.title)));
  return nodes;
}

/** A notice's text, or a line saying there is none. */
function NoticeText({ a }: { a: Announcement }) {
  const nodes = noticeBody(a);
  return nodes.length ? <RichText nodes={nodes} /> : <p className="text-ink-3">FBS gives no more detail for this one.</p>;
}

/** One notice's identity: its text, so a notice SMU edits counts as new again. */
function noticeId(a: Announcement): string {
  let hash = 5381;
  for (const ch of `${a.title}\u0000${a.body}`) hash = ((hash * 33) ^ ch.charCodeAt(0)) >>> 0;
  return hash.toString(36);
}

/** For each notice: "seen" once its toast has shown, "read" once it was opened. Notices FBS no longer sends are dropped. */
type Marks = Record<string, "seen" | "read">;
const MARKS_KEY = "fbs.announcements";
const NO_MARKS: Marks = {};

function useMarks(list: Announcement[]) {
  const [marks, setMarks] = useStored<Marks>(MARKS_KEY, NO_MARKS);
  const mark = useCallback(
    (ids: string[], as: "seen" | "read") =>
      setMarks((prev) => {
        const next: Marks = {};
        for (const a of list) {
          const id = noticeId(a);
          const was = prev[id];
          if (was) next[id] = was;
        }
        for (const id of ids) if (next[id] !== "read") next[id] = as;
        return next;
      }),
    [list, setMarks],
  );
  const unread = list.filter((a) => marks[noticeId(a)] !== "read");
  return { marks, unread, mark };
}

/** Notices toasted in this visit, so an effect that runs twice still toasts once. */
const toasted = new Set<string>();

/** Marks every notice read, for the dialog that shows them all. */
function useReadAll(list: Announcement[]) {
  const { mark } = useMarks(list);
  useEffect(() => {
    if (list.length > 0) mark(list.map(noticeId), "read");
  }, [list, mark]);
}

/**
 * The header's megaphone. A dot (and its name) says when a notice is new. Its panel lists every notice by title, with
 * the start of its text and "New" in words while unread; pressing one shows it in the panel's place, with a way back,
 * and marks it read. A notice the app has never shown gets one toast, once; nothing else interrupts.
 */
export function NoticesButton({ list, onOpen }: { list: Announcement[]; onOpen: (index: number) => void }) {
  const { marks, unread, mark } = useMarks(list);
  const toast = useToast();

  useEffect(() => {
    const fresh = list.filter((a) => !marks[noticeId(a)] && !toasted.has(noticeId(a)));
    if (fresh.length === 0) return;
    for (const a of fresh) toasted.add(noticeId(a));
    mark(fresh.map(noticeId), "seen");
    const first = fresh[0]!;
    toast({
      tone: "info",
      text: fresh.length === 1 ? `New from SMU: ${announcementTitle(first)}` : `${fresh.length} new notices from SMU`,
      action: { label: "Read", run: () => onOpen(list.indexOf(first)) },
    });
  }, [list, marks, mark, toast, onOpen]);

  if (list.length === 0) return null;
  return (
    <Popover
      className="flex max-h-[min(32rem,calc(100dvh-5rem))] w-[min(26rem,calc(100vw-1rem))] flex-col gap-2"
      trigger={
        <button
          type="button"
          data-tour="notices"
          aria-label={unread.length ? `Notices from SMU, ${unread.length} new` : "Notices from SMU"}
          className="relative flex size-10 shrink-0 items-center justify-center rounded-control text-ink-2 transition-colors hover:bg-surface-2 hover:text-ink active:bg-line"
        >
          <Megaphone className="size-4" aria-hidden />
          {unread.length > 0 && <span className="absolute top-2 right-2 size-2 rounded-full bg-brand ring-2 ring-surface" aria-hidden />}
        </button>
      }
    >
      {() => <NoticesPanel list={list} marks={marks} unread={unread.length} mark={mark} />}
    </Popover>
  );
}

function NoticesPanel({ list, marks, unread, mark }: { list: Announcement[]; marks: Marks; unread: number; mark: (ids: string[], as: "read") => void }) {
  const [open, setOpen] = useState<string | null>(null);
  const back = useRef<string | null>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const items = useRef(new Map<string, HTMLButtonElement>());
  const shown = open === null ? undefined : list.find((a) => noticeId(a) === open);

  // Focus follows the view: the notice's title when one opens, the notice it came from on the way back.
  useEffect(() => {
    if (shown) heading.current?.focus();
    else if (back.current) items.current.get(back.current)?.focus();
  }, [shown]);

  if (shown) {
    return (
      <>
        <div className="flex items-center gap-1">
          <IconButton label="All notices" onClick={() => { back.current = open; setOpen(null); }}>
            <ChevronLeft className="size-4" aria-hidden />
          </IconButton>
          <span className="text-[13px] text-ink-3">Notices from SMU</span>
        </div>
        <article className="rise min-h-0 flex-1 overflow-y-auto px-1 pb-1 text-[13px]">
          <h2 ref={heading} tabIndex={-1} className="mb-2 text-base font-semibold text-ink">
            {announcementTitle(shown)}
          </h2>
          <NoticeText a={shown} />
        </article>
      </>
    );
  }

  return (
    <>
      <div className="flex min-h-8 items-center gap-2 pl-1">
        <h2 className="flex-1 text-[13px] font-semibold text-ink">Notices from SMU</h2>
        {unread > 0 && (
          <Button variant="ghost" size="sm" onClick={() => mark(list.map(noticeId), "read")}>
            Mark all as read
          </Button>
        )}
      </div>
      <ul className="min-h-0 flex-1 divide-y divide-line overflow-y-auto rounded-control border border-line">
        {list.map((a) => {
          const id = noticeId(a);
          const fresh = marks[id] !== "read";
          const preview = a.title ? richPlainText(noticeBody(a)) : "";
          return (
            <li key={id}>
              <button
                type="button"
                ref={(el) => {
                  if (el) items.current.set(id, el);
                  else items.current.delete(id);
                }}
                onClick={() => {
                  setOpen(id);
                  mark([id], "read");
                }}
                className="flex w-full items-center gap-2.5 px-3.5 py-3 text-left transition-colors [--focus-outline-offset:-2px] hover:bg-surface-2 active:bg-line"
              >
                <span className="min-w-0 flex-1">
                  <span className={clsx("block text-[13px] text-ink", fresh ? "font-semibold" : "font-medium")}>{announcementTitle(a)}</span>
                  {preview && <span className="mt-0.5 line-clamp-2 text-xs text-ink-3">{preview}</span>}
                </span>
                {fresh && <span className="shrink-0 rounded-full bg-brand-soft px-1.5 text-[11px] leading-5 font-medium text-brand">New</span>}
                <ChevronRight className="size-4 shrink-0 text-ink-3" aria-hidden />
              </button>
            </li>
          );
        })}
      </ul>
    </>
  );
}

/** Every announcement in full, with the one that was pressed scrolled into view. Showing them counts as reading them. */
export function AnnouncementsDialog({ list, start, onClose }: { list: Announcement[]; start: number; onClose: () => void }) {
  const chosen = useRef<HTMLElement>(null);
  useReadAll(list);
  useEffect(() => {
    if (start > 0) chosen.current?.scrollIntoView({ block: "start" });
  }, [start]);
  return (
    <Dialog title={list.length === 1 ? "Announcement" : `Announcements (${list.length})`} onClose={onClose} wide>
      {list.length === 0 ? (
        <p className="text-ink-2">SMU has no announcements on FBS right now.</p>
      ) : (
        <div className="flex flex-col divide-y divide-line">
          {list.map((a, i) => (
            <article key={i} ref={i === start ? chosen : undefined} className="scroll-mt-4 py-4 first:pt-0 last:pb-0">
              <h3 className="mb-1.5 text-base font-semibold text-ink">{announcementTitle(a)}</h3>
              <NoticeText a={a} />
            </article>
          ))}
        </div>
      )}
    </Dialog>
  );
}
