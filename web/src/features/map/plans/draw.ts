/** Helpers for writing a plan's outlines. */

/** A rectangle from its top left corner to its bottom right. */
export const box = (x1: number, y1: number, x2: number, y2: number) => `M${x1},${y1} H${x2} V${y2} H${x1} Z`;

/** A shape with straight sides, from its corners in order: poly([0, 0], [10, 0], [5, 8]). */
export const poly = (...corners: [number, number][]) => `M${corners.map(([x, y]) => `${x},${y}`).join(" L")} Z`;
