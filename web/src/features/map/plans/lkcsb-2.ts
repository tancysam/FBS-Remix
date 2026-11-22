import type { Plan } from "../floors";
import { box, poly } from "./draw";

// Guessed: how each block of group study rooms is divided (the sign shows only chips), the row heights of the
// rooms 2-12 to 2-19, where the seminar rooms 2-5 to 2-8 split along the north band and the south band, and what
// the large unnamed block on the west side is. The photo of the sign leans in its lower and left parts; the plan was
// squared up and that lean removed: bands are level, strips upright, and only the stair blocks and the corner
// chamfer of the east side keep a slanted edge, as on the sign. The south band lost the most (about 30 at its ends).

export const plan: Plan = {
  building: "lkcsb",
  level: "2",
  slab:
    "M291,310 H1200 V437 H1223 L1193,516 H1182 V607 L1197,647 L1233,693 L1260,723 L1275,747 L1283,770 V826 H1297 " +
    "L1322,910 H1300 V1038 H603 V930 H588 V868 H648 V705 C648,675 621,648 583,648 H285 V512 H268 V436 H291 Z",
  voids: [box(880, 608, 988, 758)],
  spaces: [
    // North band: seminar rooms
    { id: "sr-2-5", kind: "sr", label: "2-5", d: "M602,327 C625,327 665,333 692,349 L719,366 H747 V448 H602 Z", at: [675, 405] },
    { id: "sr-2-6", kind: "sr", label: "2-6", d: "M747,366 H771 L790,355 L801,347 C820,336 850,328 880,327 V448 H747 Z", at: [815, 405] },
    { id: "sr-2-7", kind: "sr", label: "2-7", d: "M880,327 C915,327 940,334 953,343 L983,367 L1047,360 V448 H880 Z", at: [955, 405] },
    {
      id: "sr-2-8",
      kind: "sr",
      label: "2-8",
      d: "M1047,360 L1050,347 C1065,336 1085,332 1097,332 C1125,332 1150,340 1152,352 C1175,375 1182,400 1183,437 H1127 V448 H1047 Z",
      at: [1110, 405],
    },
    { id: "block-nw", kind: "other", label: "", d: "M306,436 V372 C306,350 322,335 345,335 H602 V377 H342 V436 Z", at: [380, 356] },
    {
      id: "stairs-nw",
      kind: "other",
      label: "Stairs",
      d: poly([268, 436], [342, 436], [342, 475], [375, 475], [375, 512], [268, 512]),
      at: [308, 478],
    },
    {
      id: "stairs-ne",
      kind: "other",
      label: "Stairs",
      d: poly([1127, 437], [1223, 437], [1193, 516], [1092, 516], [1092, 478], [1127, 478]),
      at: [1160, 485],
    },
    {
      id: "block-w",
      kind: "other",
      label: "",
      d: "M375,427 H575 V498 H700 V648 H718 V677 H738 V705 H648 C648,675 621,648 583,648 H285 V512 H375 Z",
      at: [500, 580],
    },
    // West strip
    { id: "cr-2-1", kind: "cr", label: "2-1", d: box(648, 705, 738, 783), at: [693, 745] },
    { id: "gsr-2-3", kind: "gsr", label: "2-3", d: box(648, 783, 695, 860), at: [671, 822] },
    { id: "gsr-2-2", kind: "gsr", label: "2-2", d: box(695, 783, 738, 860), at: [717, 822] },
    // Centre west: rooms 2-12 to 2-19, four rows of two
    { id: "gsr-2-13", kind: "gsr", label: "2-13", d: box(748, 606, 807, 654), at: [777, 630] },
    { id: "gsr-2-12", kind: "gsr", label: "2-12", d: box(807, 606, 866, 654), at: [836, 630] },
    { id: "gsr-2-15", kind: "gsr", label: "2-15", d: box(748, 654, 807, 701), at: [777, 677] },
    { id: "gsr-2-14", kind: "gsr", label: "2-14", d: box(807, 654, 866, 701), at: [836, 677] },
    { id: "gsr-2-17", kind: "gsr", label: "2-17", d: box(748, 701, 807, 749), at: [777, 725] },
    { id: "gsr-2-16", kind: "gsr", label: "2-16", d: box(807, 701, 866, 749), at: [836, 725] },
    { id: "gsr-2-19", kind: "gsr", label: "2-19", d: box(748, 749, 807, 796), at: [777, 772] },
    { id: "gsr-2-18", kind: "gsr", label: "2-18", d: box(807, 749, 866, 796), at: [836, 772] },
    { id: "block-c", kind: "other", label: "", d: box(787, 820, 847, 879), at: [817, 850] },
    // North centre
    { id: "stairs-c", kind: "other", label: "Stairs", d: box(728, 500, 785, 563), at: [757, 531] },
    {
      id: "lift-c",
      kind: "other",
      label: "Lift",
      d: poly([785, 500], [818, 500], [818, 493], [846, 493], [846, 552], [835, 552], [835, 563], [827, 563], [827, 585], [785, 585]),
      at: [815, 528],
    },
    { id: "gsr-2-11", kind: "gsr", label: "2-11", d: box(860, 496, 920, 543), at: [890, 519] },
    { id: "gsr-2-9", kind: "gsr", label: "2-9", d: box(920, 496, 980, 543), at: [950, 519] },
    { id: "gsr-2-10", kind: "gsr", label: "2-10", d: box(860, 543, 920, 590), at: [890, 566] },
    { id: "gsr-2-8", kind: "gsr", label: "2-8", d: box(920, 543, 980, 590), at: [950, 566] },
    { id: "print", kind: "other", label: "Print", d: box(980, 500, 1060, 560), at: [1020, 530] },
    // East centre
    { id: "gsr-2-7", kind: "gsr", label: "2-7", d: box(1000, 606, 1058, 653), at: [1029, 629] },
    { id: "gsr-2-6", kind: "gsr", label: "2-6", d: box(1058, 606, 1116, 653), at: [1087, 629] },
    { id: "gsr-2-5", kind: "gsr", label: "2-5", d: box(1000, 653, 1058, 700), at: [1029, 676] },
    { id: "gsr-2-4", kind: "gsr", label: "2-4", d: box(1058, 653, 1116, 700), at: [1087, 676] },
    { id: "escalator", kind: "other", label: "Escalator", d: box(1030, 728, 1138, 761), at: [1084, 744] },
    // South centre block: rooms 2-20 to 2-25 and the toilets and lifts
    { id: "gsr-2-20", kind: "gsr", label: "2-20", d: box(872, 800, 928, 848), at: [900, 824] },
    { id: "gsr-2-22", kind: "gsr", label: "2-22", d: box(928, 800, 984, 848), at: [956, 824] },
    { id: "gsr-2-24", kind: "gsr", label: "2-24", d: box(984, 800, 1040, 848), at: [1012, 824] },
    { id: "gsr-2-21", kind: "gsr", label: "2-21", d: box(872, 848, 928, 896), at: [900, 872] },
    { id: "gsr-2-23", kind: "gsr", label: "2-23", d: box(928, 848, 984, 896), at: [956, 872] },
    { id: "gsr-2-25", kind: "gsr", label: "2-25", d: box(984, 848, 1040, 896), at: [1012, 872] },
    { id: "core-s", kind: "other", label: "Toilets, lift", d: box(1040, 800, 1163, 896), at: [1101, 848] },
    // South east corner
    {
      id: "lift-se",
      kind: "other",
      label: "Lift",
      d: poly([1195, 800], [1247, 800], [1247, 758], [1275, 758], [1283, 770], [1283, 826], [1230, 826], [1230, 910], [1195, 910]),
      at: [1214, 850],
    },
    { id: "stairs-se", kind: "other", label: "Stairs", d: poly([1230, 826], [1297, 826], [1322, 910], [1230, 910]), at: [1270, 860] },
    // South band: seminar rooms 2-4 and 2-3, group study room 2-1, seminar rooms 2-2 and 2-1
    { id: "stairs-sw", kind: "other", label: "Stairs", d: box(588, 868, 697, 930), at: [642, 899] },
    {
      id: "sr-2-4",
      kind: "sr",
      label: "2-4",
      d: "M623,930 H697 V910 H790 V986 H767 C765,1008 741,1017 708,1017 C682,1017 662,1008 655,994 C642,974 627,955 623,930 Z",
      at: [725, 970],
    },
    {
      id: "sr-2-3",
      kind: "sr",
      label: "2-3",
      d: "M790,910 H927 V1014 C915,1019 893,1020 873,1018 C853,1015 837,1004 826,986 H790 Z",
      at: [858, 965],
    },
    { id: "gsr-2-1", kind: "gsr", label: "2-1", d: box(927, 910, 1005, 1014), at: [966, 962] },
    {
      id: "sr-2-2",
      kind: "sr",
      label: "2-2",
      d: poly([1005, 910], [1117, 910], [1117, 986], [1100, 987], [1081, 1000], [1062, 1009], [1042, 1014], [1005, 1014]),
      at: [1062, 950],
    },
    {
      id: "sr-2-1",
      kind: "sr",
      label: "2-1",
      d: "M1117,910 H1290 L1281,914 C1281,940 1271,964 1257,986 C1244,1005 1222,1018 1202,1018 C1182,1018 1166,1008 1160,998 L1154,986 H1117 Z",
      at: [1195, 950],
    },
  ],
};
