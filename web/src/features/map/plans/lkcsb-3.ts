import type { Plan } from "../floors";
import { box, poly } from "./draw";

// Guessed: how each block of group study rooms is divided (the sign shows only chips), the row heights of the
// rooms 3-1 to 3-8 and 3-22 to 3-29, where the seminar rooms split along the north and south bands, and the
// printing room beside the south east stairs (the sign names it outside the block). The photo of the sign leans in
// its lower and left parts; the plan was squared up and that lean removed: bands are level, strips upright, and only
// the stair blocks, the room 3-8 and the corner chamfer of the east side keep a slanted edge, as on the sign.

export const plan: Plan = {
  building: "lkcsb",
  level: "3",
  slab:
    "M353,320 H1243 V452 H1260 L1228,517 V563 H1240 V626 H1230 V637 L1263,683 L1293,737 L1307,758 L1313,763 V826 L1348,912 H1330 " +
    "V1036 H652 V934 H637 V874 H689 V690 H666 C664,672 646,652 623,648 H342 V517 H325 V437 H353 Z",
  voids: [box(912, 612, 1031, 760)],
  spaces: [
    // North band: seminar rooms
    {
      id: "sr-3-5",
      kind: "sr",
      label: "3-5",
      d: "M377,437 L382,400 L392,372 L403,360 C415,348 430,340 443,339 C470,337 485,340 492,345 L503,355 L510,365 L523,372 H535 V452 H433 V437 Z",
      at: [470, 400],
    },
    {
      id: "sr-3-6",
      kind: "sr",
      label: "3-6",
      d: "M535,372 H570 L577,368 L593,350 C605,343 612,341 620,340 C635,338 650,337 660,337 V452 H535 Z",
      at: [598, 405],
    },
    {
      id: "sr-3-7",
      kind: "sr",
      label: "3-7",
      d: "M660,337 C690,336 715,339 727,342 L747,350 L757,363 L777,377 L797,377 V452 H660 Z",
      at: [730, 405],
    },
    {
      id: "sr-3-8",
      kind: "sr",
      label: "3-8",
      d: "M797,377 L837,375 L850,357 C860,352 865,349 870,347 C885,343 895,342 900,342 L919,341 V452 H797 Z",
      at: [858, 410],
    },
    {
      id: "sr-3-9",
      kind: "sr",
      label: "3-9",
      d: "M919,341 L933,340 L977,342 L997,350 L1005,357 L1013,365 L1030,378 L1049,379 V452 H919 Z",
      at: [982, 410],
    },
    {
      id: "sr-3-10",
      kind: "sr",
      label: "3-10",
      d: "M1049,379 H1080 L1090,370 L1093,362 L1107,353 C1112,350 1120,349 1123,349 L1143,350 L1170,358 C1182,364 1190,368 1193,373 C1205,385 1215,410 1220,423 L1223,452 H1049 Z",
      at: [1125, 410],
    },
    { id: "stairs-nw", kind: "other", label: "Stairs", d: box(325, 437, 433, 517), at: [379, 477] },
    {
      id: "stairs-ne",
      kind: "other",
      label: "Stairs",
      d: poly([1167, 452], [1260, 452], [1228, 517], [1132, 517], [1132, 490], [1167, 490]),
      at: [1205, 488],
    },
    // West band: classrooms 3-5 to 3-2, toilets, and the rooms 3-8 and 3-7 under them
    { id: "cr-3-5", kind: "cr", label: "3-5", d: poly([342, 517], [403, 517], [403, 533], [447, 533], [447, 648], [342, 648]), at: [398, 590] },
    { id: "cr-3-4", kind: "cr", label: "3-4", d: poly([447, 533], [455, 533], [455, 517], [537, 517], [537, 648], [447, 648]), at: [492, 590] },
    { id: "cr-3-3", kind: "cr", label: "3-3", d: box(537, 517, 627, 648), at: [582, 583] },
    { id: "cr-3-2", kind: "cr", label: "3-2", d: box(627, 517, 703, 648), at: [665, 583] },
    { id: "toilets-w", kind: "other", label: "Toilets", d: box(703, 505, 753, 648), at: [728, 580] },
    { id: "gsr-3-8", kind: "gsr", label: "3-8", d: poly([638, 648], [714, 648], [714, 690], [666, 690]), at: [691, 670] },
    { id: "gsr-3-7", kind: "gsr", label: "3-7", d: box(714, 648, 756, 690), at: [735, 669] },
    // West strip: rooms 3-6 to 3-1
    { id: "gsr-3-6", kind: "gsr", label: "3-6", d: box(689, 702, 730, 752), at: [710, 727] },
    { id: "gsr-3-5", kind: "gsr", label: "3-5", d: box(730, 702, 771, 752), at: [750, 727] },
    { id: "gsr-3-4", kind: "gsr", label: "3-4", d: box(689, 752, 730, 803), at: [710, 778] },
    { id: "gsr-3-3", kind: "gsr", label: "3-3", d: box(730, 752, 771, 803), at: [750, 778] },
    { id: "gsr-3-2", kind: "gsr", label: "3-2", d: box(689, 817, 730, 865), at: [710, 841] },
    { id: "gsr-3-1", kind: "gsr", label: "3-1", d: box(730, 817, 771, 865), at: [750, 841] },
    // North centre
    { id: "stairs-c", kind: "other", label: "Stairs", d: box(779, 505, 848, 566), at: [813, 536] },
    {
      id: "lift-c",
      kind: "other",
      label: "Lift",
      d: poly([848, 505], [867, 505], [867, 501], [895, 501], [895, 558], [875, 562], [875, 590], [827, 590], [827, 566], [848, 566]),
      at: [872, 535],
    },
    { id: "gsr-3-21", kind: "gsr", label: "3-21", d: box(925, 514, 977, 556), at: [951, 535] },
    { id: "gsr-3-19", kind: "gsr", label: "3-19", d: box(977, 514, 1029, 556), at: [1003, 535] },
    { id: "gsr-3-17", kind: "gsr", label: "3-17", d: box(1029, 514, 1081, 565), at: [1055, 540] },
    { id: "gsr-3-20", kind: "gsr", label: "3-20", d: box(915, 556, 969, 604), at: [942, 580] },
    { id: "gsr-3-18", kind: "gsr", label: "3-18", d: box(969, 556, 1023, 604), at: [996, 580] },
    // East: rooms 3-9 to 3-12
    { id: "gsr-3-9", kind: "gsr", label: "3-9", d: box(1132, 517, 1178, 563), at: [1155, 542] },
    { id: "gsr-3-10", kind: "gsr", label: "3-10", d: box(1178, 517, 1228, 563), at: [1203, 542] },
    { id: "gsr-3-12", kind: "gsr", label: "3-12", d: box(1135, 570, 1188, 623), at: [1161, 596] },
    { id: "gsr-3-11", kind: "gsr", label: "3-11", d: poly([1188, 570], [1222, 570], [1222, 563], [1240, 563], [1240, 623], [1188, 623]), at: [1213, 596] },
    // Centre: rooms 3-22 to 3-29 (four rows of two, leaning with the photo) and 3-13 to 3-16
    { id: "gsr-3-23", kind: "gsr", label: "3-23", d: box(790, 616, 844, 662), at: [817, 639] },
    { id: "gsr-3-22", kind: "gsr", label: "3-22", d: box(844, 616, 898, 662), at: [871, 639] },
    { id: "gsr-3-25", kind: "gsr", label: "3-25", d: box(790, 662, 844, 708), at: [817, 685] },
    { id: "gsr-3-24", kind: "gsr", label: "3-24", d: box(844, 662, 898, 708), at: [871, 685] },
    { id: "gsr-3-27", kind: "gsr", label: "3-27", d: box(790, 708, 844, 754), at: [817, 731] },
    { id: "gsr-3-26", kind: "gsr", label: "3-26", d: box(844, 708, 898, 754), at: [871, 731] },
    { id: "gsr-3-29", kind: "gsr", label: "3-29", d: box(790, 754, 844, 800), at: [817, 777] },
    { id: "gsr-3-28", kind: "gsr", label: "3-28", d: box(844, 754, 898, 800), at: [871, 777] },
    { id: "gsr-3-15", kind: "gsr", label: "3-15", d: box(1037, 630, 1092, 678), at: [1064, 654] },
    { id: "gsr-3-14", kind: "gsr", label: "3-14", d: box(1092, 630, 1147, 678), at: [1119, 654] },
    { id: "gsr-3-16", kind: "gsr", label: "3-16", d: box(1037, 678, 1092, 726), at: [1064, 702] },
    { id: "gsr-3-13", kind: "gsr", label: "3-13", d: box(1092, 678, 1147, 726), at: [1119, 702] },
    { id: "escalator", kind: "other", label: "Escalator", d: box(1073, 738, 1181, 770), at: [1127, 754] },
    { id: "block-c", kind: "other", label: "", d: box(836, 824, 888, 875), at: [862, 849] },
    // South centre block: rooms 3-30 to 3-35 and the toilets and lifts
    { id: "gsr-3-30", kind: "gsr", label: "3-30", d: box(916, 794, 970, 846), at: [943, 820] },
    { id: "gsr-3-32", kind: "gsr", label: "3-32", d: box(970, 794, 1024, 846), at: [997, 820] },
    { id: "gsr-3-34", kind: "gsr", label: "3-34", d: box(1024, 794, 1078, 846), at: [1051, 820] },
    { id: "gsr-3-31", kind: "gsr", label: "3-31", d: box(916, 846, 970, 898), at: [943, 872] },
    { id: "gsr-3-33", kind: "gsr", label: "3-33", d: box(970, 846, 1024, 898), at: [997, 872] },
    { id: "gsr-3-35", kind: "gsr", label: "3-35", d: box(1024, 846, 1078, 898), at: [1051, 872] },
    { id: "core-s", kind: "other", label: "Toilets, lift", d: box(1078, 794, 1201, 898), at: [1139, 846] },
    // South east corner
    {
      id: "lift-se",
      kind: "other",
      label: "Lift",
      d: poly([1230, 799], [1280, 799], [1280, 826], [1263, 826], [1263, 912], [1230, 912]),
      at: [1248, 860],
    },
    { id: "print-se", kind: "other", label: "Print", d: box(1280, 763, 1313, 826), at: [1296, 794] },
    { id: "stairs-se", kind: "other", label: "Stairs", d: poly([1263, 826], [1313, 826], [1348, 912], [1263, 912]), at: [1305, 868] },
    // South band: seminar rooms 3-4 and 3-3, classroom 3-1, seminar rooms 3-2 and 3-1
    { id: "stairs-sw", kind: "other", label: "Stairs", d: box(637, 874, 747, 934), at: [692, 904] },
    {
      id: "sr-3-4",
      kind: "sr",
      label: "3-4",
      d: "M662,934 H747 V912 H836 V984 H807 C806,1001 791,1010 771,1014 C746,1019 722,1016 708,1004 C693,990 683,972 675,958 C668,948 662,942 662,934 Z",
      at: [755, 970],
    },
    {
      id: "sr-3-3",
      kind: "sr",
      label: "3-3",
      d: "M836,912 H941 V1014 H902 C888,1012 878,1005 871,997 L864,984 H836 Z",
      at: [895, 965],
    },
    { id: "cr-3-1", kind: "cr", label: "3-1", d: box(941, 912, 1017, 1014), at: [979, 963] },
    {
      id: "sr-3-2",
      kind: "sr",
      label: "3-2",
      d: poly([1017, 912], [1153, 912], [1153, 983], [1132, 986], [1114, 998], [1100, 1007], [1083, 1011], [1050, 1014], [1017, 1014]),
      at: [1085, 955],
    },
    {
      id: "sr-3-1",
      kind: "sr",
      label: "3-1",
      d: "M1153,912 H1313 L1307,942 L1297,970 L1284,986 C1274,1002 1262,1012 1248,1014 C1233,1015 1216,1010 1208,1002 L1194,992 L1184,983 H1153 Z",
      at: [1225, 950],
    },
  ],
};
