// Guessed: how the seminar block is split (4-3 and 4-2 evenly), the rows of group study rooms (even thirds),
// the round block at the south-west (arcs drawn by eye), and the sizes of blocks the sign only names.
// The sign also shows group study room 4-3 and classroom 4-2, and its east seminar chip reads "4-2" twice;
// the east one is drawn as 4-1.
import type { Plan } from "../floors";
import { box, poly } from "./draw";

/** A light well in the north or south row of offices. */
const well = (x1: number, x2: number, y: number) => box(x1, y, x2, y + 21);

export const plan: Plan = {
  building: "soe",
  level: "4",
  slab:
    "M318,380 H1250 V477 H1232 V507 H1267 L1247,587 H1195 V618 L1217,622 L1245,697 L1263,773 L1242,778 L1260,850 H1228 V877 H1238 V982 H595 V900 " +
    "C590,912 570,925 547,931 C520,940 480,940 455,928 L452,945 C415,930 392,895 387,860 L408,845 C400,820 400,790 410,765 " +
    "C425,735 440,718 444,708 L385,587 L307,503 H338 V470 H318 Z",
  voids: [
    "M642,632 H943 V648 H913 V710 H943 V728 H642 Z",
    well(463, 511, 512),
    well(541, 598, 512),
    well(626, 687, 512),
    well(717, 776, 512),
    well(805, 849, 512),
    well(902, 944, 512),
    well(977, 1031, 512),
    well(1058, 1112, 512),
    well(700, 757, 820),
    well(803, 847, 820),
    well(878, 922, 820),
    well(973, 1028, 820),
    well(1073, 1107, 820),
  ],
  spaces: [
    { id: "sr-4-4", kind: "sr", label: "4-4", d: "M618,877 H723 V980 H597 V902 Z", at: [668, 935] },
    { id: "sr-4-3", kind: "sr", label: "4-3", d: box(800, 878, 914, 980), at: [857, 929] },
    { id: "sr-4-2", kind: "sr", label: "4-2", d: box(914, 878, 1025, 980), at: [970, 929] },
    { id: "sr-4-1", kind: "sr", label: "4-1", d: box(1105, 878, 1234, 980), at: [1170, 929] },
    { id: "gsr-4-3", kind: "gsr", label: "4-3", d: box(943, 728, 1028, 779), at: [985, 753] },
    // The directory shows a walkway beside 4-4 and 4-5, ending at 4-6.
    { id: "gsr-4-4", kind: "gsr", label: "4-4", d: box(1038, 878, 1105, 912), at: [1072, 895] },
    { id: "gsr-4-5", kind: "gsr", label: "4-5", d: box(1038, 912, 1105, 946), at: [1072, 929] },
    { id: "gsr-4-6", kind: "gsr", label: "4-6", d: box(1025, 946, 1105, 980), at: [1065, 963] },
    { id: "gsr-4-7", kind: "gsr", label: "4-7", d: box(723, 878, 790, 908), at: [757, 893] },
    { id: "gsr-4-8", kind: "gsr", label: "4-8", d: box(723, 908, 790, 945), at: [757, 926] },
    { id: "gsr-4-9", kind: "gsr", label: "4-9", d: box(723, 945, 800, 980), at: [761, 962] },
    {
      id: "gsr-4-10",
      kind: "gsr",
      label: "4-10",
      d: "M432,882 L510,850 L545,925 C520,933 480,933 455,924 Z",
      at: [485, 898],
    },
    { id: "cr-4-1", kind: "cr", label: "4-1", d: box(863, 728, 943, 818), at: [903, 773] },
    {
      id: "cr-4-2",
      kind: "cr",
      label: "4-2",
      d: "M500,710 V757 L518,793 L423,873 C410,860 405,820 410,790 C415,750 450,718 500,710 Z",
      at: [462, 790],
    },
    {
      id: "iti",
      kind: "other",
      label: "Trading institute",
      d: "M637,815 L510,850 L545,925 C575,918 588,910 597,902 L618,877 C628,860 634,840 637,815 Z",
      at: [585, 872],
    },
    { id: "psychology-lab", kind: "other", label: "Psychology lab", d: box(680, 728, 863, 818), at: [771, 773] },
    { id: "ta-room", kind: "other", label: "", d: box(943, 779, 1028, 818), at: [985, 798] },
    { id: "toilets-e", kind: "other", label: "Toilets", d: box(1052, 730, 1110, 820), at: [1081, 775] },
    { id: "lift", kind: "other", label: "Lift", d: box(913, 648, 943, 710), at: [928, 679] },
    {
      id: "stairs-core",
      kind: "other",
      label: "Stairs, lift",
      d: "M522,710 C560,712 595,735 613,752 L593,772 H522 Z",
      at: [555, 743],
    },
    { id: "meeting-w", kind: "other", label: "Meeting rooms", d: box(558, 653, 642, 710), at: [600, 681] },
    {
      id: "stairs-w",
      kind: "other",
      label: "Stairs",
      d: poly([315, 507], [405, 507], [405, 547], [443, 547], [443, 585], [387, 585]),
      at: [375, 545],
    },
    { id: "pantry-w", kind: "other", label: "", d: box(405, 509, 443, 547), at: [424, 528] },
    { id: "print-w", kind: "other", label: "Print", d: box(463, 533, 512, 630), at: [487, 581] },
    { id: "toilets-w", kind: "other", label: "Toilets", d: box(512, 575, 556, 630), at: [534, 602] },
    { id: "meeting-ne", kind: "other", label: "Meeting", d: box(975, 535, 1030, 630), at: [1002, 582] },
    { id: "lift-ne", kind: "other", label: "Lift", d: box(1030, 583, 1058, 630), at: [1044, 606] },
    { id: "print-ne", kind: "other", label: "Print", d: box(1060, 535, 1112, 630), at: [1086, 582] },
    {
      id: "stairs-e",
      kind: "other",
      label: "Stairs",
      d: poly([1173, 509], [1265, 509], [1245, 586], [1137, 586], [1137, 550], [1173, 550]),
      at: [1210, 548],
    },
    { id: "pantry-e", kind: "other", label: "", d: box(1137, 509, 1173, 550), at: [1155, 530] },
    {
      id: "faculty-lounge",
      kind: "other",
      label: "Faculty lounge",
      d: poly([1137, 700], [1243, 700], [1260, 772], [1137, 772]),
      at: [1195, 736],
    },
    {
      id: "stairs-se",
      kind: "other",
      label: "Stairs",
      d: poly([1167, 784], [1238, 784], [1255, 848], [1167, 848]),
      at: [1205, 816],
    },
    { id: "print-e", kind: "other", label: "Print", d: box(1135, 813, 1167, 876), at: [1151, 845] },
  ],
};
