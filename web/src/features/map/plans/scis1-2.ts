import type { Plan } from "../floors";
import { box } from "./draw";

/** A seminar room on the north side: straight at the bottom, rounded at the top. */
const dome = (x1: number, x2: number) => `M${x1},430 V372 C${x1},258 ${x2},258 ${x2},372 V430 Z`;

export const plan: Plan = {
  building: "scis1",
  level: "2",
  slab:
    "M357,270 H1240 V405 H1285 L1185,518 H1130 V575 H832 V676 H775 V700 C860,700 930,740 912,790 C890,850 800,930 740,985 " +
    "C690,1040 620,1065 580,1045 C480,1000 420,940 420,860 L362,850 L392,758 L378,755 V512 L348,405 H357 Z",
  spaces: [
    { id: "sr-2-1", kind: "sr", label: "2-1", d: dome(410, 608), at: [509, 380] },
    { id: "sr-2-2", kind: "sr", label: "2-2", d: "M645,430 V372 C645,300 720,280 801,280 V430 Z", at: [730, 380] },
    { id: "sr-2-3", kind: "sr", label: "2-3", d: "M801,430 V280 C882,280 958,300 958,372 V430 Z", at: [874, 380] },
    { id: "sr-2-4", kind: "sr", label: "2-4", d: dome(990, 1188), at: [1089, 380] },
    { id: "gsr-2-1", kind: "gsr", label: "2-1", d: box(438, 690, 484, 775), at: [461, 733] },
    { id: "gsr-2-2", kind: "gsr", label: "2-2", d: "M389,550 H475 V600 H403 Z", at: [437, 576] },
    { id: "gsr-2-3", kind: "gsr", label: "2-3", d: "M375,500 H445 V550 H389 Z", at: [413, 526] },
    { id: "gsr-2-4", kind: "gsr", label: "2-4", d: box(445, 500, 515, 550), at: [480, 526] },
    { id: "gsr-2-5", kind: "gsr", label: "2-5", d: box(904, 490, 952, 565), at: [928, 528] },
    { id: "gsr-2-6", kind: "gsr", label: "2-6", d: box(857, 490, 904, 565), at: [880, 528] },
    { id: "gsr-2-7", kind: "gsr", label: "2-7", d: box(810, 490, 857, 565), at: [833, 528] },
    { id: "stairs-nw", kind: "other", label: "Stairs", d: "M348,405 H410 V430 H470 V445 H515 V500 H375 Z", at: [430, 465] },
    { id: "stairs-ne", kind: "other", label: "Stairs", d: "M1188,405 H1285 L1185,518 H1085 V450 H1125 V430 H1188 Z", at: [1170, 472] },
    { id: "stairs-sw", kind: "other", label: "Stairs", d: "M392,758 L438,767 V775 H482 V850 H362 Z", at: [425, 812] },
    { id: "core", kind: "other", label: "Toilets, lift", d: box(545, 493, 732, 568), at: [638, 531] },
    { id: "escalator", kind: "other", label: "Escalator", d: box(555, 618, 700, 655), at: [627, 637] },
    { id: "lift", kind: "other", label: "Lift", d: box(780, 597, 828, 672), at: [804, 635] },
    { id: "toilets", kind: "other", label: "Toilets", d: box(550, 702, 705, 775), at: [627, 739] },
    { id: "print", kind: "other", label: "Print", d: box(484, 690, 530, 775), at: [507, 733] },
    { id: "lounge", kind: "other", label: "Student lounge", d: "M482,775 H705 L650,995 L500,970 V850 H482 Z", at: [588, 885] },
  ],
};
