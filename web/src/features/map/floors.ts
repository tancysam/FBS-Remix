/**
 * Floor plans for locating a room. Each floor is traced from the floor directory photographed at
 * https://paulchensc.blogspot.com/2011/06/smu-gsr-and-sr-location-plan.html (June 2011). The directory
 * shows where each room sits and the outline of the building, not the walls between rooms, so rooms
 * that share a block are divided evenly. Units are the pixels of the photograph. No two spaces may
 * overlap: each gets its own walls on the map page, and one running under another shows through.
 *
 * The plans take liberties where the directory crams rooms together: a tight cluster of group study rooms is
 * drawn larger than on the sign, out into the corridor around it, and its neighbours give way, so that every
 * room can show its letters and number (a test in `test/floors.test.ts` holds every floor to that).
 *
 * A floor's outlines live in a file of their own under `plans/`.
 * What a building is called, here and in FBS, is in `BUILDINGS`.
 */
import { plan as lkcsb2 } from "./plans/lkcsb-2";
import { plan as lkcsb3 } from "./plans/lkcsb-3";
import { plan as lks2 } from "./plans/lks-2";
import { plan as lks3 } from "./plans/lks-3";
import { plan as lks4 } from "./plans/lks-4";
import { plan as lks5 } from "./plans/lks-5";
import { plan as scis1Level2 } from "./plans/scis1-2";
import { plan as scis1Level3 } from "./plans/scis1-3";
import { plan as soa2 } from "./plans/soa-2";
import { plan as soa3 } from "./plans/soa-3";
import { plan as soe2 } from "./plans/soe-2";
import { plan as soe3 } from "./plans/soe-3";
import { plan as soe4 } from "./plans/soe-4";
import { plan as soe5 } from "./plans/soe-5";

export type RoomKind = "gsr" | "sr" | "cr" | "pr";
export type SpaceKind = RoomKind | "other";

export interface Space {
  /** "gsr-2-3" for a bookable room (its kind, then its number), any unique word for the rest. */
  id: string;
  kind: SpaceKind;
  /** What is written on the plan: "2-3", "Stairs". May be empty for a space the directory does not name. */
  label: string;
  /** The outline of its walls, as an SVG path of absolute M, L, H, V, C and Z commands. */
  d: string;
  /** Where the label sits. */
  at: [number, number];
}

/** One floor as it was traced. */
export interface Plan {
  building: BuildingId;
  level: string;
  /** The outline of the whole floor. */
  slab: string;
  /** Holes in the floor, such as an atrium. */
  voids?: string[];
  spaces: Space[];
}

/** Each building that has a floor drawn: its name in the floor picker, and how FBS starts the names of its rooms. */
export const BUILDINGS = {
  scis1: { name: "School of Computing and Information Systems 1", prefix: "SCIS1", match: /^(scis1|sis)\b/i },
  soe: { name: "School of Economics / School of Computing and Information Systems 2", prefix: "SOE/SCIS2", match: /^(soe|soss)\b/i },
  lkcsb: { name: "Lee Kong Chian School of Business", prefix: "LKCSB", match: /^(lkcsb|sob)\b/i },
  soa: { name: "School of Accountancy", prefix: "SOA", match: /^(soa|sol)\b/i },
  lks: { name: "Li Ka Shing Library", prefix: "LKS Library", match: /^(lks|li ka shing)/i },
} satisfies Record<string, { name: string; prefix: string; match: RegExp }>;
export type BuildingId = keyof typeof BUILDINGS;

export interface Floor extends Plan {
  /** "scis1-2": the building and the level. */
  id: string;
  /** The building, as the floor picker names it. */
  name: string;
  title: string;
  /** The start of the name FBS gives the rooms on this floor ("SCIS1 GSR 2-3"). */
  prefix: string;
}

const PLANS: Plan[] = [scis1Level2, scis1Level3, lkcsb2, lkcsb3, soa2, soa3, soe2, soe3, soe4, soe5, lks2, lks3, lks4, lks5];

export const FLOORS: Floor[] = PLANS.map((plan) => {
  const { name, prefix } = BUILDINGS[plan.building];
  return { ...plan, id: `${plan.building}-${plan.level}`, name, prefix, title: `${name}, level ${plan.level}` };
});

/**
 * Each kind of bookable room: what it is called, the letters that mark it on a plan, how FBS names its rooms
 * ("SCIS1 Seminar Room 2-1"), how to tell one from its FBS name, and the FBS facility types its rooms are listed under.
 */
export const KINDS: Record<RoomKind, { label: string; plural: string; short: string; fbsName: string; named: RegExp; fbsType: RegExp }> = {
  gsr: { label: "Group study room", plural: "Group study rooms", short: "GSR", fbsName: "GSR", named: /\bgsr\b|group study/i, fbsType: /group study/i },
  sr: { label: "Seminar room", plural: "Seminar rooms", short: "SR", fbsName: "Seminar Room", named: /seminar room|\bsr\b/i, fbsType: /seminar/i },
  cr: { label: "Classroom", plural: "Classrooms", short: "CR", fbsName: "Classroom", named: /classroom|\bcr\b/i, fbsType: /classroom/i },
  pr: { label: "Project room", plural: "Project rooms", short: "PR", fbsName: "Project Room", named: /project room|\bpr\b/i, fbsType: /project room/i },
};
export const ROOM_KINDS = Object.keys(KINDS) as RoomKind[];

/** The name FBS gives a bookable room on the plan: "SCIS1 GSR 2-3". */
export const spaceName = (floor: Floor, space: Space) => (space.kind === "other" ? space.label : `${floor.prefix} ${KINDS[space.kind].fbsName} ${space.label}`);

/**
 * The rooms drawn on a floor that FBS does not list, given the ones it does and whether its list for a kind is in.
 * The map leaves them off. A kind none of whose rooms on the floor FBS lists is kept whole: that is more likely a name
 * FBS spells differently, or a type this account cannot see, than every room having gone.
 */
export function unlisted(floor: Plan, listed: ReadonlySet<string>, answered: (kind: RoomKind) => boolean): string[] {
  return floor.spaces.flatMap((s) =>
    s.kind !== "other" && !listed.has(s.id) && answered(s.kind) && floor.spaces.some((o) => o.kind === s.kind && listed.has(o.id)) ? [s.id] : [],
  );
}

/** Where a room is, from its FBS name. Undefined when its floor has not been drawn yet. */
export function locate(name: string): { floor: Floor; space: Space } | undefined {
  const text = name.trim();
  const kind = ROOM_KINDS.find((k) => KINDS[k].named.test(text));
  const number = /(\d+)[-.](\d+)$/.exec(text);
  if (!kind || !number) return undefined;
  const floor = FLOORS.find((f) => BUILDINGS[f.building].match.test(text) && f.level === number[1]);
  const space = floor?.spaces.find((s) => s.id === `${kind}-${number[1]}-${number[2]}`);
  return floor && space ? { floor, space } : undefined;
}
