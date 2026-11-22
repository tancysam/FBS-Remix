import type { Plan } from "../floors";
import { box, poly } from "./draw";

// Traced from the library's own 2022 plan ("Find my project room"), which replaced the 2011 directory for this
// building: the Learning Commons took the west wing, and the project rooms are now 2-0 to 2-5. Pixels are of that plan
// scaled to 1200 high. Guessed: the curves of the west wing and of the seating along it, drawn as a few
// curves, and the lift and stairs block in the lounge.
export const plan: Plan = {
  building: "lks",
  level: "2",
  slab:
    "M143,900 L152,860 L166,600 C180,380 300,60 500,18 C640,25 790,250 815,470 V483 H799 V513 H1143 V312 H1093 V75 " +
    "C1093,65 1100,58 1112,57 L1243,44 V68 H1476 V1092 H1239 V1144 L1099,1101 L977,1073 C955,1065 944,1045 944,1029 H712 " +
    "V1085 C712,1100 705,1108 700,1108 L566,1144 V1079 H552 L545,1099 L344,1153 C260,1175 180,1100 170,1000 L160,935 Z",
  spaces: [
    { id: "pr-2-0", kind: "pr", label: "2-0", d: box(1166, 163, 1240, 228), at: [1203, 196] },
    { id: "pr-2-1", kind: "pr", label: "2-1", d: box(1240, 70, 1318, 163), at: [1279, 117] },
    { id: "pr-2-2", kind: "pr", label: "2-2", d: box(1318, 70, 1395, 163), at: [1356, 117] },
    { id: "pr-2-3", kind: "pr", label: "2-3", d: box(1395, 70, 1474, 163), at: [1434, 117] },
    { id: "pr-2-5", kind: "pr", label: "2-5", d: box(570, 527, 623, 621), at: [596, 574] },
    { id: "pr-2-4", kind: "pr", label: "2-4", d: box(623, 527, 676, 621), at: [649, 574] },
    { id: "printing", kind: "other", label: "Printing room", d: box(570, 369, 676, 479), at: [623, 424] },
    { id: "phones", kind: "other", label: "Phone booths", d: box(570, 479, 676, 527), at: [623, 503] },
    { id: "stairs-n", kind: "other", label: "Stairs", d: poly([406, 84], [576, 84], [638, 145], [585, 199], [406, 199]), at: [490, 142] },
    { id: "stairs-ne", kind: "other", label: "Stairs", d: poly([1095, 76], [1112, 59], [1240, 47], [1240, 163], [1166, 163], [1166, 228], [1095, 228]), at: [1140, 140] },
    { id: "seating", kind: "other", label: "", d: "M266,253 C312,262 344,320 344,400 V600 C344,720 300,840 162,865 L172,600 L184,520 L194,459 L214,385 L244,297 Z", at: [280, 560] },
    { id: "escalator", kind: "other", label: "Escalator", d: box(857, 621, 921, 726), at: [889, 673] },
    { id: "security", kind: "other", label: "Security", d: box(1068, 597, 1179, 676), at: [1123, 636] },
    { id: "lifts-e", kind: "other", label: "Lifts", d: box(1179, 626, 1318, 687), at: [1248, 656] },
    { id: "book-drop", kind: "other", label: "Book drop", d: box(1150, 687, 1340, 752), at: [1250, 720] },
    { id: "service-desk", kind: "other", label: "Service desk", d: "M1050,748 C1050,721 1072,699 1099,699 C1126,699 1148,721 1148,748 C1148,775 1126,797 1099,797 C1072,797 1050,775 1050,748 Z", at: [1099, 748] },
    { id: "lifts-w", kind: "other", label: "Lifts", d: box(749, 827, 843, 881), at: [796, 854] },
    { id: "stairs-w", kind: "other", label: "Stairs", d: "M843,827 H962 V912 C962,935 942,950 916,950 C890,950 869,935 869,912 V881 H843 Z", at: [915, 880] },
    { id: "toilets", kind: "other", label: "Toilets", d: box(484, 916, 626, 1019), at: [555, 968] },
    { id: "stairs-se", kind: "other", label: "Stairs", d: poly([1099, 907], [1182, 907], [1182, 966], [1237, 966], [1237, 1060], [1099, 1060]), at: [1150, 1010] },
    { id: "course-reserves", kind: "other", label: "Course reserves", d: box(1237, 907, 1474, 1058), at: [1355, 982] },
    {
      id: "hive",
      kind: "other",
      label: "Hive",
      d: poly([156, 917], [360, 917], [372, 1019], [400, 1019], [412, 1132], [340, 1148], [270, 1140], [218, 1096], [184, 1038], [172, 980], [163, 935]),
      at: [280, 1030],
    },
  ],
};
