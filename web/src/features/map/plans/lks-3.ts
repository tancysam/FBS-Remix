import type { Plan } from "../floors";
import { box, poly } from "./draw";

// Traced from the library's own 2022 plan ("Find my project room"), which replaced the 2011 directory for this
// building; the project rooms are now 3-1 to 3-5. Pixels are of that plan scaled to 1200 high. Guessed: the curves of
// the west wing, and where the library office ends behind the toilets and stairs in the south-east.
export const plan: Plan = {
  building: "lks",
  level: "3",
  slab:
    "M159,600 C175,380 300,55 490,18 C640,25 790,250 815,470 V483 H797 V517 H1003 V190 H1093 V75 " +
    "C1093,65 1100,58 1112,57 L1243,42 V68 H1483 V1092 H1235 V1144 L1092,1106 L1080,1139 L850,1078 L768,1066 V1026 H714 " +
    "V1078 L686,1104 L562,1144 L566,1081 H548 L545,1097 L362,1144 C250,1170 170,1080 162,960 C155,880 146,800 149,700 Z",
  spaces: [
    { id: "pr-3-1", kind: "pr", label: "3-1", d: box(669, 368, 733, 440), at: [701, 404] },
    { id: "pr-3-2", kind: "pr", label: "3-2", d: box(669, 440, 733, 518), at: [701, 479] },
    { id: "pr-3-5", kind: "pr", label: "3-5", d: box(1116, 378, 1187, 459), at: [1151, 418] },
    { id: "pr-3-4", kind: "pr", label: "3-4", d: box(1116, 459, 1187, 542), at: [1151, 500] },
    { id: "pr-3-3", kind: "pr", label: "3-3", d: box(1116, 542, 1187, 625), at: [1151, 583] },
    { id: "printing", kind: "other", label: "Printing room", d: poly([396, 62], [440, 44], [530, 36], [605, 64], [668, 125], [590, 195], [396, 195]), at: [500, 120] },
    { id: "consultation", kind: "other", label: "Consultation room", d: poly([562, 368], [669, 368], [669, 548], [733, 548], [733, 612], [562, 612]), at: [640, 580] },
    { id: "investment-studio", kind: "other", label: "Investment studio", d: box(562, 612, 733, 735), at: [647, 673] },
    {
      id: "stairs-ne",
      kind: "other",
      label: "Stairs",
      d: poly([1095, 76], [1112, 59], [1240, 45], [1243, 70], [1277, 70], [1277, 195], [1228, 195], [1228, 258], [1122, 258], [1122, 190], [1095, 190]),
      at: [1180, 130],
    },
    {
      id: "office",
      kind: "other",
      label: "Library office",
      d: poly([1187, 378], [1277, 378], [1277, 70], [1481, 70], [1481, 1090], [1238, 1090], [1238, 787], [1116, 787], [1116, 625], [1187, 625]),
      at: [1380, 700],
    },
    { id: "toilet-e", kind: "other", label: "Toilet", d: box(1090, 891, 1238, 962), at: [1164, 926] },
    { id: "stairs-se", kind: "other", label: "Stairs", d: poly([1048, 962], [1238, 962], [1236, 1142], [1092, 1104], [1092, 1042], [1048, 1042]), at: [1160, 1030] },
    { id: "lift", kind: "other", label: "Lift", d: box(745, 826, 810, 882), at: [777, 854] },
    { id: "toilet-mid", kind: "other", label: "Toilet", d: box(810, 826, 875, 882), at: [842, 854] },
    { id: "stairs-mid", kind: "other", label: "Stairs", d: poly([875, 826], [992, 826], [958, 990], [877, 990]), at: [922, 900] },
    { id: "toilet-w", kind: "other", label: "Toilet", d: poly([569, 883], [660, 883], [660, 933], [699, 933], [699, 988], [569, 988]), at: [614, 945] },
    { id: "stairs-sw", kind: "other", label: "Stairs", d: poly([569, 988], [712, 988], [712, 1077], [686, 1101], [569, 1139]), at: [636, 1045] },
  ],
};
