import { useQuery } from "@tanstack/react-query";
import clsx from "clsx";
import { Plus, X } from "lucide-react";
import { useState } from "react";
import { api, type CoBooker } from "../../lib/api";
import { useDebounced } from "../../lib/hooks";
import { Button, IconButton, SearchField, Spinner } from "../../ui/kit";

/** FBS finds people by name or email, so the email is the most exact thing to send back. */
export const personKey = (p: CoBooker) => /[\w.+-]+@[\w.-]+/.exec(p.label)?.[0] ?? p.label;
/** The name alone. FBS labels people as `NAME(email)` or `NAME <email>`. */
export const personName = (p: CoBooker) => p.label.replace(/\s*[(<][^()<>]*@[^()<>]*[)>]\s*$/, "").trim() || p.label;

/** The co-bookers FBS asks for: those added so far, a search for more, and people you booked with recently. */
export function CoBookerPicker({
  slot,
  useType,
  required,
  people,
  onChange,
  recent,
}: {
  /** The room and time FBS checks eligibility against. */
  slot: { spaceId: string; date: string; start: string; end: string };
  useType: string;
  required: number;
  people: CoBooker[];
  onChange: (people: CoBooker[]) => void;
  recent: CoBooker[];
}) {
  const [search, setSearch] = useState("");
  const searchText = useDebounced(search.trim(), 300);
  const wantsPeople = required > people.length;
  const found = useQuery({
    queryKey: ["cobookers", slot.spaceId, slot.date, slot.start, slot.end, useType, searchText],
    queryFn: () => api.coBookers({ ...slot, search: searchText, useType }),
    enabled: wantsPeople && searchText.length >= 2,
    staleTime: 60_000,
    retry: false,
  });
  const matches = (found.data?.matches ?? []).filter((m) => !people.some((p) => p.id === m.id)).slice(0, 6);
  const suggestions = recent.filter((r) => !people.some((p) => p.id === r.id)).slice(0, 4);

  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-baseline justify-between">
        <span className="text-xs font-medium text-ink-2">Co-bookers</span>
        <span className={clsx("text-xs", people.length === required ? "text-ok" : "text-ink-3")}>
          {people.length} of {required} added
        </span>
      </div>
      {people.length > 0 && (
        <ul className="flex flex-col gap-1.5">
          {people.map((p) => (
            <li key={p.id} className="flex items-center gap-2 rounded-inner bg-surface-2 py-1.5 pr-1 pl-3">
              <span className="min-w-0 flex-1 truncate" title={p.label}>
                {personName(p)}
              </span>
              <IconButton label={`Remove ${personName(p)}`} className="size-7" onClick={() => onChange(people.filter((x) => x.id !== p.id))}>
                <X className="size-4" />
              </IconButton>
            </li>
          ))}
        </ul>
      )}
      {wantsPeople && (
        <>
          <SearchField
            label="Search for a co-booker by name or email"
            hideLabel
            value={search}
            onChange={setSearch}
            placeholder="Search by name or email"
          />
          {searchText.length >= 2 ? (
            <ul className="flex flex-col" aria-label="People found" aria-busy={found.isFetching}>
              {found.isFetching && <li className="px-1 py-1.5"><Spinner label="Searching…" /></li>}
              {found.isError && <li className="px-1 py-1.5 text-[13px] text-danger">{found.error.message}</li>}
              {found.isSuccess && !found.isFetching && matches.length === 0 && <li className="px-1 py-1.5 text-[13px] text-ink-2">Nobody eligible matches "{searchText}".</li>}
              {!found.isFetching &&
                matches.map((m) => (
                  <li key={m.id}>
                    <button
                      type="button"
                      className="flex w-full items-center gap-2 rounded-inner px-2 py-1.5 text-left hover:bg-surface-2 active:bg-surface-2"
                      onClick={() => {
                        onChange([...people, m]);
                        setSearch("");
                      }}
                    >
                      <Plus className="size-4 shrink-0 text-brand" aria-hidden />
                      <span className="min-w-0 flex-1 truncate">{m.label}</span>
                    </button>
                  </li>
                ))}
            </ul>
          ) : (
            suggestions.length > 0 && (
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-xs text-ink-3">Recent</span>
                {suggestions.map((p) => (
                  <Button
                    key={p.id}
                    variant="secondary"
                    size="sm"
                    className="max-w-full rounded-full"
                    title={p.label}
                    aria-label={`Add ${personName(p)}`}
                    icon={<Plus className="size-3 shrink-0" aria-hidden />}
                    onClick={() => onChange([...people, p])}
                  >
                    <span className="block max-w-[14rem] truncate">{personName(p)}</span>
                  </Button>
                ))}
              </div>
            )
          )}
        </>
      )}
    </div>
  );
}
