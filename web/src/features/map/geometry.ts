/** Plain geometry for the floor plans. No three.js here, so it runs in the tests. */

export type Point = [number, number];

/**
 * The corners of an SVG path made of absolute M, L, H, V, C and Z commands, clockwise on screen.
 * A curve becomes `steps` straight pieces.
 */
export function outline(d: string, steps = 18): Point[] {
  const pts: Point[] = [];
  let x = 0;
  let y = 0;
  const add = (nx: number, ny: number) => {
    x = nx;
    y = ny;
    const last = pts.at(-1);
    if (!last || Math.hypot(last[0] - x, last[1] - y) > 0.01) pts.push([x, y]);
  };
  for (const [, command, rest = ""] of d.matchAll(/([MLHVCZ])([^MLHVCZ]*)/g)) {
    const n = (rest.match(/-?\d+(?:\.\d+)?/g) ?? []).map(Number);
    if (command === "M" || command === "L") for (let i = 0; i + 1 < n.length; i += 2) add(n[i]!, n[i + 1]!);
    else if (command === "H") add(n[0] ?? x, y);
    else if (command === "V") add(x, n[0] ?? y);
    else if (command === "C") {
      for (let i = 0; i + 5 < n.length; i += 6) {
        const x0 = x;
        const y0 = y;
        for (let k = 1; k <= steps; k++) {
          const t = k / steps;
          const u = 1 - t;
          add(
            u * u * u * x0 + 3 * u * u * t * n[i]! + 3 * u * t * t * n[i + 2]! + t * t * t * n[i + 4]!,
            u * u * u * y0 + 3 * u * u * t * n[i + 1]! + 3 * u * t * t * n[i + 3]! + t * t * t * n[i + 5]!,
          );
        }
      }
    }
  }
  const first = pts[0];
  const last = pts.at(-1);
  if (first && last && pts.length > 1 && Math.hypot(first[0] - last[0], first[1] - last[1]) < 0.01) pts.pop();
  let area = 0;
  pts.forEach((p, i) => {
    const q = pts[(i + 1) % pts.length]!;
    area += p[0] * q[1] - q[0] * p[1];
  });
  return area < 0 ? pts.reverse() : pts;
}

/** A clockwise polygon moved outwards by `by` on every side (inwards when negative), with mitred corners. */
export function grow(pts: Point[], by: number): Point[] {
  const normals = pts.map((a, i): Point => {
    const b = pts[(i + 1) % pts.length]!;
    const dx = b[0] - a[0];
    const dy = b[1] - a[1];
    const length = Math.hypot(dx, dy) || 1;
    return [dy / length, -dx / length];
  });
  return pts.map((p, i) => {
    const a = normals[(i - 1 + pts.length) % pts.length]!;
    const b = normals[i]!;
    // A very sharp corner would shoot off into the distance, so its mitre is cut short.
    const k = Math.max(0.3, 1 + a[0] * b[0] + a[1] * b[1]);
    return [p[0] + ((a[0] + b[0]) / k) * by, p[1] + ((a[1] + b[1]) / k) * by];
  });
}

/**
 * How big one unit of wall is on a floor. Each floor is traced from its own photograph, so their sizes differ a
 * little; walls and lettering are sized for a floor 940 units across and scaled by this for any other.
 */
export const unitOf = (box: { minX: number; minY: number; maxX: number; maxY: number }) => Math.max(box.maxX - box.minX, box.maxY - box.minY) / 940;

export function extent(pts: Point[]): { minX: number; minY: number; maxX: number; maxY: number } {
  const xs = pts.map((p) => p[0]);
  const ys = pts.map((p) => p[1]);
  return { minX: Math.min(...xs), minY: Math.min(...ys), maxX: Math.max(...xs), maxY: Math.max(...ys) };
}

/** Whether a point is inside a polygon. */
export function inside(p: Point, poly: Point[]): boolean {
  let hit = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i]!;
    const [xj, yj] = poly[j]!;
    if (yi > p[1] !== yj > p[1] && p[0] < ((xj - xi) * (p[1] - yi)) / (yj - yi) + xi) hit = !hit;
  }
  return hit;
}

const turn = (a: Point, b: Point, c: Point) => Math.sign((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]));
const cross = (a: Point, b: Point, c: Point, d: Point) => turn(a, b, c) * turn(a, b, d) < 0 && turn(c, d, a) * turn(c, d, b) < 0;
const sides = (poly: Point[]) => poly.map((p, i): [Point, Point] => [p, poly[(i + 1) % poly.length]!]);

/** Whether two outlines cover some of the same ground. Sharing a wall does not count, nor does a sliver under 1.5 units. */
export function overlap(a: Point[], b: Point[]): boolean {
  const [ai, bi] = [grow(a, -1.5), grow(b, -1.5)];
  return ai.some((p) => inside(p, b)) || bi.some((p) => inside(p, a)) || sides(ai).some(([p, q]) => sides(bi).some(([r, s]) => cross(p, q, r, s)));
}

/**
 * The width of the largest box of a given shape (its width over its height) that fits inside a polygon with its middle
 * on `at`. 0 when `at` is outside.
 */
export function widest(poly: Point[], at: Point, ratio: number): number {
  if (!inside(at, poly)) return 0;
  const box = extent(poly);
  const [x, y] = at;
  const fits = (w: number) => {
    const [hw, hh] = [w / 2, w / ratio / 2];
    const rect: Point[] = [[x - hw, y - hh], [x + hw, y - hh], [x + hw, y + hh], [x - hw, y + hh]];
    if (!rect.every((p) => inside(p, poly))) return false;
    if (poly.some((p) => Math.abs(p[0] - x) < hw && Math.abs(p[1] - y) < hh)) return false;
    return !sides(rect).some(([p, q]) => sides(poly).some(([r, s]) => cross(p, q, r, s)));
  };
  let lo = 0;
  let hi = Math.max(box.maxX - box.minX, (box.maxY - box.minY) * ratio);
  for (let i = 0; i < 22; i++) {
    const mid = (lo + hi) / 2;
    if (fits(mid)) lo = mid;
    else hi = mid;
  }
  return lo;
}
