import type { CoBooker } from "../../lib/api";

/** The words of a search or a name, lower-cased. Names may separate parts with commas ("TAN EE, ALEX"). */
export const wordsOf = (text: string) => text.toLowerCase().split(/[\s,]+/).filter(Boolean);

/** The name alone. FBS labels people as `NAME(email)` or `NAME <email>`. */
export const nameOnly = (label: string) => label.replace(/\s*[(<][^()<>]*@[^()<>]*[)>]\s*$/, "").trim() || label;

/** The email in a label, or "" when it has none. */
export const emailOf = (label: string) => /[\w.+-]+@[\w.-]+/.exec(label)?.[0] ?? "";

/** Whether every word searched starts a word of the person's name, in any order ("tan al" finds "ALEX TAN"). */
export function nameMatches(label: string, search: string): boolean {
  const wanted = wordsOf(search);
  const name = wordsOf(nameOnly(label));
  return wanted.length > 0 && wanted.every((w) => name.some((n) => n.startsWith(w)));
}

/**
 * FBS matches each word anywhere in the name or the email, so "tan" also finds "accountancy" and the people
 * looked for can come last. This puts people booked with recently first (most recent first), then those whose
 * name holds every word searched, then everyone else. Within each, FBS's order is kept.
 */
export function orderCoBookers(found: CoBooker[], search: string, recent: CoBooker[]): CoBooker[] {
  const recentAt = new Map(recent.map((p, i) => [p.id, i]));
  const rank = (p: CoBooker) => (recentAt.has(p.id) ? 0 : nameMatches(p.label, search) ? 1 : 2);
  return found
    .map((person, at) => ({ person, at, rank: rank(person) }))
    .sort((a, b) => a.rank - b.rank || (a.rank === 0 ? recentAt.get(a.person.id)! - recentAt.get(b.person.id)! : a.at - b.at))
    .map((x) => x.person);
}
