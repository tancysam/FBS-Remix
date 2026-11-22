import type { Plan } from "../floors";
import { box, poly } from "./draw";

// Traced from the library's own 2022 plan ("Find my project room"), which replaced the 2011 directory for this
// building; the project rooms are 4-1, 4-2, 4-4 to 4-16 and 4-18 (there is no 4-3 or 4-17). Pixels are of that plan
// scaled to 1200 high. Guessed: the curves of the west wing, and the notches of the toilet block in the south-east.
export const plan: Plan = {
  building: "lks",
  level: "4",
  slab:
    "M159,600 C175,380 300,55 485,18 C640,25 795,250 821,485 H799 V520 H1003 V200 H1098 V78 C1098,66 1106,57 1117,56 L1244,44 " +
    "V70 L1471,73 V1094 H1237 V1148 L1092,1106 L1080,1144 L850,1078 L770,1069 V1031 H716 V1083 L686,1111 L564,1148 L568,1086 " +
    "H550 V1099 L400,1146 C330,1160 250,1125 208,1090 C190,1075 180,1055 175,1030 L154,916 L147,890 C143,820 145,700 159,600 Z",
  spaces: [
    { id: "pr-4-1", kind: "pr", label: "4-1", d: poly([714, 968], [784, 968], [770, 1029], [716, 1029]), at: [745, 998] },
    { id: "pr-4-2", kind: "pr", label: "4-2", d: box(787, 888, 853, 968), at: [820, 928] },
    { id: "pr-4-4", kind: "pr", label: "4-4", d: box(671, 374, 734, 445), at: [702, 410] },
    { id: "pr-4-5", kind: "pr", label: "4-5", d: box(671, 445, 734, 500), at: [702, 472] },
    { id: "pr-4-6", kind: "pr", label: "4-6", d: box(671, 528, 734, 620), at: [702, 574] },
    { id: "pr-4-9", kind: "pr", label: "4-9", d: box(1091, 428, 1161, 495), at: [1126, 461] },
    { id: "pr-4-8", kind: "pr", label: "4-8", d: box(1091, 495, 1161, 562), at: [1126, 528] },
    { id: "pr-4-7", kind: "pr", label: "4-7", d: box(1091, 562, 1161, 628), at: [1126, 595] },
    { id: "pr-4-10", kind: "pr", label: "4-10", d: box(1278, 529, 1344, 602), at: [1311, 565] },
    { id: "pr-4-11", kind: "pr", label: "4-11", d: box(1278, 602, 1344, 668), at: [1311, 635] },
    { id: "pr-4-12", kind: "pr", label: "4-12", d: box(1278, 668, 1344, 736), at: [1311, 702] },
    { id: "pr-4-13", kind: "pr", label: "4-13", d: box(1278, 736, 1344, 808), at: [1311, 772] },
    { id: "pr-4-16", kind: "pr", label: "4-16", d: box(1237, 996, 1303, 1092), at: [1270, 1044] },
    { id: "pr-4-15", kind: "pr", label: "4-15", d: box(1303, 996, 1390, 1092), at: [1346, 1044] },
    { id: "pr-4-14", kind: "pr", label: "4-14", d: box(1390, 996, 1469, 1092), at: [1429, 1044] },
    { id: "pr-4-18", kind: "pr", label: "4-18", d: box(1156, 152, 1244, 263), at: [1200, 208] },
    { id: "stairs-n", kind: "other", label: "Stairs", d: poly([398, 95], [578, 95], [602, 68], [668, 128], [590, 198], [398, 198]), at: [490, 146] },
    { id: "stairs-ne", kind: "other", label: "Stairs", d: poly([1100, 78], [1117, 59], [1242, 47], [1244, 152], [1156, 152], [1156, 263], [1100, 263]), at: [1128, 160] },
    { id: "block-w", kind: "other", label: "", d: box(565, 374, 671, 620), at: [618, 497] },
    { id: "block-e", kind: "other", label: "", d: poly([1161, 428], [1344, 428], [1344, 529], [1278, 529], [1278, 808], [1239, 808], [1239, 628], [1161, 628]), at: [1200, 500] },
    { id: "lift", kind: "other", label: "Lift", d: box(747, 832, 853, 881), at: [800, 856] },
    { id: "printing", kind: "other", label: "Printing room", d: poly([714, 867], [747, 867], [747, 881], [787, 881], [787, 968], [714, 968]), at: [750, 925] },
    { id: "stairs-mid", kind: "other", label: "Stairs", d: poly([853, 832], [996, 832], [951, 996], [853, 996]), at: [905, 910] },
    { id: "toilet-w", kind: "other", label: "Toilet", d: box(573, 867, 677, 966), at: [625, 916] },
    { id: "stairs-sw", kind: "other", label: "Stairs", d: poly([573, 968], [714, 968], [714, 1082], [686, 1109], [567, 1145], [568, 1087]), at: [640, 1030] },
    { id: "toilet-e", kind: "other", label: "Toilet", d: poly([1092, 867], [1104, 867], [1104, 907], [1134, 907], [1134, 867], [1164, 867], [1164, 966], [1092, 966]), at: [1128, 940] },
    {
      id: "stairs-se",
      kind: "other",
      label: "Stairs",
      d: poly([1092, 968], [1237, 968], [1237, 1146], [1093, 1106], [1076, 1048], [1052, 1048], [1052, 1022], [1092, 1022]),
      at: [1165, 1040],
    },
  ],
};
