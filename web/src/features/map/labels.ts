import type { Floor, Space } from "./floors";
import { extent, grow, inside, outline, type Point, unitOf, widest } from "./geometry";

/**
 * How the writing on a plan is fitted into its rooms. A bookable room shows its letters and its number ("GSR" and "3-2"):
 * the letters over the number, both on one line, or that line up the side of a tall narrow room, whichever fits. Every
 * room on a floor gets the same size where it can. Writing sits in the middle of its room, and moves only when it would
 * not fit there at that size. Other spaces ("Stairs") are written across or up the
 * side, and left out where they cannot be read. Sizes here are in em of the label's font; answers are in plan units.
 */

/** Space kept between writing and the walls, for a floor 940 units across: half a wall, and some air. */
const INSET = 6;
/** The room's letters are this share of the size of its number. */
export const LETTERS = 0.75;
/** The space between the letters and the number on one line, in em. */
export const GAP = 0.3;

/** A block of writing's width and height, in em. */
export type Size = [number, number];
export type Layout = "stack" | "line" | "turn";

export interface Placed {
  layout: Layout;
  /** Font size, in the same units as `most` and `least`. */
  size: number;
  /**
   * A room too small for its writing even at the smallest size. The plans are drawn so that no room is (a test holds
   * them to it), but should one be, its writing is still shown, on a small backing of its own so it reads over the walls.
   */
  tag?: boolean;
  hidden?: boolean;
  /** Written away from the middle of its room, at the place that holds it largest. */
  moved?: boolean;
}

/** How large a block of writing can be in the middle of a space, and how large anywhere in it, and where. */
export interface Fit {
  home: number;
  middle: Point;
  size: number;
  at: Point;
}

/** The middle of a polygon: the balance point of its area, or `fallback` when that is outside it (a crescent). */
function centre(poly: Point[], fallback: Point): Point {
  let area = 0;
  let x = 0;
  let y = 0;
  poly.forEach((p, i) => {
    const q = poly[(i + 1) % poly.length]!;
    const k = p[0] * q[1] - q[0] * p[1];
    area += k;
    x += (p[0] + q[0]) * k;
    y += (p[1] + q[1]) * k;
  });
  if (!area) return fallback;
  const c: Point = [x / (3 * area), y / (3 * area)];
  return inside(c, poly) ? c : fallback;
}

const insides = new WeakMap<Floor, Map<string, Point[]>>();
/** Each space's outline moved in from its walls. */
function inner(floor: Floor, space: Space): Point[] {
  let all = insides.get(floor);
  if (!all) {
    const inset = INSET * unitOf(extent(outline(floor.slab)));
    all = new Map(floor.spaces.map((s) => [s.id, grow(outline(s.d), -inset)]));
    insides.set(floor, all);
  }
  return all.get(space.id)!;
}

/** How many places across and down a space is tried for its writing, besides its label spot. */
const TRIES = 9;

const found = new WeakMap<Floor, Map<string, Fit>>();

/**
 * The largest font size, in plan units, at which a block of writing `size` em fits in a space, and where it goes.
 * Kept, since a block's shape only changes when the font loads.
 */
export function room(floor: Floor, space: Space, size: Size): Fit {
  let kept = found.get(floor);
  if (!kept) found.set(floor, (kept = new Map()));
  const key = `${space.id} ${size[0].toFixed(2)} ${size[1].toFixed(2)}`;
  let fit = kept.get(key);
  if (!fit) kept.set(key, (fit = search(floor, space, size)));
  return fit;
}

function search(floor: Floor, space: Space, [w, h]: Size): Fit {
  const poly = inner(floor, space);
  const middle = centre(poly, space.at);
  if (!(w > 0 && h > 0)) return { home: 0, middle, size: 0, at: middle };
  const ratio = w / h;
  const home = widest(poly, middle, ratio) / w;
  let best = { size: home, at: middle };
  const box = extent(poly);
  for (let i = 1; i <= TRIES; i++) {
    for (let j = 1; j <= TRIES; j++) {
      const at: Point = [box.minX + ((box.maxX - box.minX) * i) / (TRIES + 1), box.minY + ((box.maxY - box.minY) * j) / (TRIES + 1)];
      if (!inside(at, poly)) continue;
      const size = widest(poly, at, ratio) / w;
      if (size > best.size) best = { size, at };
    }
  }
  return { home, middle, ...best };
}

/** A bookable room's three ways of being written, from the size of its letters and of its number. */
export function roomBlocks(letters: Size, number: Size): Record<Layout, Size> {
  const line: Size = [letters[0] + GAP + number[0], Math.max(letters[1], number[1])];
  return { stack: [Math.max(letters[0], number[0]), letters[1] + number[1]], line, turn: [line[1], line[0]] };
}

/** A label's largest size in the middle of its room and anywhere in it, in any unit, such as pixels. */
export type Room = { home: number; size: number };

/** The first way of writing that fits `size` in the middle of the room, else the first that fits it anywhere. */
function pick<L extends Layout>(f: Record<L, Room>, order: L[], size: number): { layout: L; moved?: boolean } {
  const still = order.find((l) => f[l].home >= size);
  if (still) return { layout: still };
  return { layout: order.find((l) => f[l].size >= size) ?? order[0]!, moved: true };
}

/**
 * How each label on a floor is written, from the largest size each way fits.
 * Bookable rooms share one size: the largest three rooms in four can take, leaving out any room too small for even
 * `least`. A room smaller than that size gets its own; one too small for `least` is a tag. Each room is written over
 * two lines where that fits, then on one, then up the side, in its middle where that fits. Other spaces are a little
 * smaller than the rooms, and hidden below `faint`. Choosing a room changes none of this, so nothing moves on a click.
 */
export function arrange(
  rooms: Map<string, Record<Layout, Room>>,
  others: Map<string, Record<"line" | "turn", Room>>,
  { most, least, faint }: { most: number; least: number; faint: number },
): Map<string, Placed> {
  const best = (f: Record<string, Room>) => Math.max(...Object.values(f).map((r) => r.size));
  // One cramped room should not shrink a whole floor's writing, so the size is the one that fits three rooms in four.
  const sizes = [...rooms.values()].map(best).filter((b) => b >= least).sort((x, y) => x - y);
  const shared = Math.min(most, sizes[Math.floor((sizes.length - 1) / 4)] ?? most);
  const placed = new Map<string, Placed>();
  for (const [id, f] of rooms) {
    if (best(f) < least) placed.set(id, { layout: "line", size: least, tag: true });
    else {
      const size = Math.min(shared, best(f));
      placed.set(id, { ...pick(f, ["stack", "line", "turn"], size), size });
    }
  }
  const quiet = Math.max(faint, shared * 0.85);
  for (const [id, f] of others) {
    // Writing up the side only when writing across is too small and turning buys a good deal more size.
    const turn = f.line.size < quiet && f.turn.size > f.line.size * 1.25;
    const size = Math.min(quiet, turn ? f.turn.size : f.line.size);
    placed.set(id, { ...pick(f, turn ? ["turn"] : ["line"], size), size, hidden: size < faint });
  }
  return placed;
}

/** What a label measures in em: one line for an ordinary space, letters and number for a bookable room. */
export type Measure = { text: Size } | { letters: Size; number: Size };

/**
 * Every label on a floor: how it is written, how large in plan units times `scale`, and where its middle goes on the plan.
 * `measure` gives a space's writing in em, or nothing for a space without a label.
 */
export function layOut(
  floor: Floor,
  measure: (space: Space) => Measure | undefined,
  scale: number,
  type: { most: number; least: number; faint: number },
): Map<string, Placed & { at: Point }> {
  const fits = new Map<string, Partial<Record<Layout, Fit>>>();
  const rooms = new Map<string, Record<Layout, Room>>();
  const others = new Map<string, Record<"line" | "turn", Room>>();
  const scaled = (f: Fit): Room => ({ home: f.home * scale, size: f.size * scale });
  for (const space of floor.spaces) {
    const m = measure(space);
    if (!m) continue;
    if ("text" in m) {
      const [w, h] = m.text;
      const f = { line: room(floor, space, [w, h]), turn: room(floor, space, [h, w]) };
      fits.set(space.id, f);
      others.set(space.id, { line: scaled(f.line), turn: scaled(f.turn) });
    } else {
      const blocks = roomBlocks(m.letters, m.number);
      const f = { stack: room(floor, space, blocks.stack), line: room(floor, space, blocks.line), turn: room(floor, space, blocks.turn) };
      fits.set(space.id, f);
      rooms.set(space.id, { stack: scaled(f.stack), line: scaled(f.line), turn: scaled(f.turn) });
    }
  }
  const placed = new Map<string, Placed & { at: Point }>();
  for (const [id, p] of arrange(rooms, others, type)) {
    const f = fits.get(id)![p.layout]!;
    placed.set(id, { ...p, at: p.moved ? f.at : f.middle });
  }
  return placed;
}
