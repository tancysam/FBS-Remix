/**
 * The building and facility type filters each hold one ID or several, separated by commas (a URL parameter such as
 * `type=T1,T2`). Kept apart from `service.ts` so the board and the demo's sample service can both use it.
 */

/** The IDs in a building or facility type filter, in the order given. Blanks and repeats are dropped. */
export const idList = (text: string | undefined): string[] =>
  [...new Set((text ?? "").split(",").map((id) => id.trim()).filter(Boolean))];

/** The filter text for a list of IDs; undefined for none, which means "all". */
export const idText = (ids: string[]): string | undefined => idList(ids.join(",")).join(",") || undefined;

/**
 * A search with several buildings or facility types, as one search per building and type pair. FBS's own search
 * page sends one of each, so the board does too and joins the answers. Each part has at most one of each.
 */
export function searchParts<Q extends { building?: string; type?: string }>(q: Q): Q[] {
  const buildings = idList(q.building);
  const types = idList(q.type);
  return (buildings.length ? buildings : [""]).flatMap((building) =>
    (types.length ? types : [""]).map((type) => ({ ...q, building, type })),
  );
}
