import clsx from "clsx";

const PAL: Record<string, string> = {
  L: "#3a4aae",
  B: "#26348c",
  D: "#1a2466",
  S: "#e8ebfa",
  G: "#4a5bc4",
  g: "#232d66",
  H: "#7483e0",
  K: "#ffd166",
  Y: "#ffd166",
  A: "#f2a93b",
  O: "#f28a24",
  o: "#c4571a",
  W: "#ffe8bd",
  k: "#6b2a0c",
  e: "#2a1208",
  p: "#ff8fa3",
};

const rep = (n: number, row: string) => Array<string>(n).fill(row);

const BG = [
  "...LLLLLLLLLLLLLLLLLLLLLLLLLLLLLLLLLLLLLLLLLLLLLLLLLL...",
  "..BBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBB..",
  ".BBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBB.",
  ...rep(2, "BBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBB"),
  ...rep(2, "BBBBBBBBBBBBBSSSSSSSSSSSSSSSSSSSBBBBBBBBBBBBBBBBBBBBBBBB"),
  "BBBBBBBBBBBBBSSAAAAAAAAAAAAAAASSBBBBBBBBBBBBBBBBBBBBBBBB",
  ...rep(20, "BBBBBBBBBBBBBSSAYYYYYYYYYYYYYYSSBBBBBBBBBBBBBBBBBBBBBBBB"),
  "DDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDD",
  ".DDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDD.",
  "..DDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDD..",
  "...DDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDD...",
];

const SPILL = ["AAAAAAAAAAAAAAAA......", "AAAAAAAAAAAAAAAAAA....", "AAAAAAAAAAAAAAAAAAAA..", ".AAAAAAAAAAAAAAAAAAAAA"];

const DOOR_0 = ["HHHHHHHHHHHHHHg", ...rep(9, "GGGGGGGGGGGGGGg"), ...rep(3, "GGGGGGGGGGGGKGg"), ...rep(8, "GGGGGGGGGGGGGGg")];
const DOOR_1 = [
  "........HHg",
  "...HHHHHGGg",
  "HHHGGGGGGGg",
  ...rep(9, "GGGGGGGGGGg"),
  ...rep(3, "GGGGGGGGKGg"),
  ...rep(8, "GGGGGGGGGGg"),
  "...GGGGGGGg",
  "........GGg",
];
const DOOR_2 = ["....g", "...Hg", "..HGg", ".HGGg", "HGGGg", ...rep(20, "GGGGg"), ".GGGg", "..GGg", "....g"];
const DOOR_3 = rep(28, "gG");
const DOOR_4 = ["g...", "gH..", "gG..", "gGH.", "gGGH", ...rep(20, "gGGG"), "gGG.", "gG..", "g..."];
const DOOR_5 = [
  "gH......",
  "gGHH....",
  "gGGGHH..",
  "gGGGGGHH",
  ...rep(8, "gGGGGGGG"),
  ...rep(3, "gGKGGGGG"),
  ...rep(10, "gGGGGGGG"),
  "gGGGG...",
  "gG......",
];

const WALK_0 = [
  "...............",
  "..........k...k",
  ".kk.......kOOOk",
  "kOk.......keOek",
  "kOk..kkkkkkWpWk",
  "kOkkkOoOoOkkkk.",
  ".kOOOOoOoOOWWk.",
  "..kOOOOOOOOWWk.",
  "..kkkkOOOkkkkk.",
  "..kOk.koOk..kOk",
  "..kkk.kkk...kkk",
];
const WALK_1 = [
  "..........k...k",
  ".kk.......kOOOk",
  "kOk.......keOek",
  "kOk..kkkkkkWpWk",
  "kOkkkOoOoOkkkk.",
  ".kOOOOoOoOOWWk.",
  "..kOOOOOOOOWWk.",
  "...kkOOOOOkkkk.",
  "....kOk..kOk...",
  "....kWk..kWk...",
  "....kkk..kkk...",
];
const WALK_2 = [
  "...............",
  "..........k...k",
  "..kk......kOOOk",
  ".kOk......keOek",
  ".kOk.kkkkkkWpWk",
  ".kOkkkOoOoOkkk.",
  "..kOOOOoOoOWWk.",
  "..kOOOOOOOOWWk.",
  "..kkkkOOOkkkkk.",
  "...kOk.kOk.kOk.",
  "...kkk.kkk.kkk.",
];
const WALK_3 = [
  "..........k...k",
  "..kk......kOOOk",
  ".kOk......keOek",
  ".kOk.kkkkkkWpWk",
  ".kOkkkOoOoOkkk.",
  "..kOOOOoOoOWWk.",
  "..kOOOOOOOOWWk.",
  "...kkOOOOOkkkk.",
  "....kOk..kOk...",
  "....kWk..kWk...",
  "....kkk..kkk...",
];
const SIT = [
  ".........k...k.",
  ".........kOOOk.",
  ".........keOek.",
  ".........kWpWk.",
  ".........kkWkk.",
  ".....kkkkkOWWk.",
  "...kkOOOOOOkWWk",
  "..kOOoOOOOOkWWk",
  ".kOOOoOOOOOkWWk",
  ".kOOOOOOOOOkWWk",
  "kOkkkkkkkkkkkkk",
];

type Part = [x: number, y: number, rows: string[]];

function art(className: string, w: number, h: number, parts: Part[]) {
  const paths: Record<string, string> = {};
  for (const [ox, oy, rows] of parts) {
    rows.forEach((row, y) => {
      for (let x = 0; x < row.length; ) {
        const c = row.charAt(x);
        let end = x;
        while (row.charAt(end) === c) end++;
        if (c !== ".") paths[c] = `${paths[c] ?? ""}M${ox + x} ${oy + y}h${end - x}v1h${x - end}z`;
        x = end;
      }
    });
  }
  return (
    <svg className={className} viewBox={`0 0 ${w} ${h}`} shapeRendering="crispEdges">
      {Object.entries(paths).map(([c, d]) => (
        <path key={c} d={d} fill={PAL[c]} />
      ))}
    </svg>
  );
}

const SCENE = (
  <>
    {art("dc-bg", 56, 32, [[0, 0, BG]])}
    <div className="dc-lit">
      {art("dc-spill", 56, 32, [[15, 28, SPILL]])}
      <div className="dc-cat">
        {art("dc-sit", 15, 11, [[0, 0, SIT]])}
        {art("dc-walk", 60, 11, [
          [0, 0, WALK_0],
          [15, 0, WALK_1],
          [30, 0, WALK_2],
          [45, 0, WALK_3],
        ])}
      </div>
    </div>
    {art("dc-door", 336, 32, [
      [15, 7, DOOR_0],
      [71, 5, DOOR_1],
      [127, 3, DOOR_2],
      [182, 3, DOOR_3],
      [233, 3, DOOR_4],
      [285, 4, DOOR_5],
    ])}
  </>
);

/** Looping pixel-art wait scene: the door opens, an orange cat walks out, turns round and walks back in. Decorative only; show status text beside it. */
export function DoorCat({ className }: { className?: string }) {
  return (
    <div aria-hidden className={clsx("dc", className)}>
      {SCENE}
    </div>
  );
}
