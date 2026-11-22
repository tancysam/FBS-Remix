// Guessed: how the classroom block is split (evenly three ways), the seminar room 5-2 inside the round block
// (its right wall continues the corridor wall down), the outline of the block's lower crescent, and the sizes of
// blocks the sign only names. The sign also shows group study room 5-3 and classrooms 5-3, 5-4 and 5-5.
import type { Plan } from "../floors";
import { box, poly } from "./draw";

/** A light well in the north or south row of offices. */
const well = (x1: number, x2: number, y: number) => box(x1, y, x2, y + 27);

export const plan: Plan = {
  building: "soe",
  level: "5",
  slab:
    "M347,412 H1252 V500 H1235 V537 H1268 L1233,617 H1200 V652 H1228 L1268,800 L1250,803 L1265,873 L1233,875 V898 H1243 V998 H613 V922 " +
    "C600,935 590,942 573,945 C560,985 505,990 477,962 L470,940 C445,920 426,880 424,840 C425,805 440,775 459,752 " +
    "L408,613 H355 L333,532 H365 V500 H347 Z",
  voids: [
    "M660,657 H953 V675 H925 V735 H953 V752 H660 Z",
    well(487, 533, 535),
    well(562, 618, 535),
    well(645, 705, 535),
    well(733, 792, 535),
    well(820, 863, 535),
    well(913, 956, 535),
    well(987, 1039, 535),
    well(1066, 1119, 535),
    box(715, 843, 771, 871),
    box(807, 843, 850, 871),
    box(899, 843, 942, 871),
    box(987, 843, 1039, 871),
    box(1081, 843, 1115, 871),
  ],
  spaces: [
    { id: "sr-5-2", kind: "sr", label: "5-2", d: "M467,765 C480,752 500,741 523,736 V800 H542 V945 C500,945 462,932 448,905 C436,880 432,858 434,838 C436,808 448,782 467,765 Z", at: [487, 850] },
    { id: "sr-5-1", kind: "sr", label: "5-1", d: box(1140, 900, 1240, 996), at: [1190, 948] },
    { id: "gsr-5-1", kind: "gsr", label: "5-1", d: box(1140, 840, 1186, 896), at: [1163, 868] },
    { id: "gsr-5-3", kind: "gsr", label: "5-3", d: box(962, 792, 1042, 842), at: [1002, 817] },
    { id: "cr-5-3", kind: "cr", label: "5-3", d: "M640,901 H750 V996 H615 V922 Z", at: [690, 950] },
    { id: "cr-5-2", kind: "cr", label: "5-2", d: box(750, 901, 910, 996), at: [830, 950] },
    { id: "cr-5-1", kind: "cr", label: "5-1", d: box(910, 901, 1046, 996), at: [978, 950] },
    { id: "cr-5-5", kind: "cr", label: "5-5", d: box(698, 753, 783, 842), at: [740, 798] },
    { id: "cr-5-4", kind: "cr", label: "5-4", d: box(875, 753, 960, 842), at: [917, 798] },
    { id: "research", kind: "other", label: "Research", d: box(783, 753, 875, 842), at: [829, 798] },
    { id: "annex", kind: "other", label: "", d: box(962, 753, 1042, 792), at: [1002, 772] },
    { id: "toilets-e", kind: "other", label: "Toilets", d: box(1060, 753, 1117, 842), at: [1088, 798] },
    {
      id: "faculty-lounge",
      kind: "other",
      label: "Faculty lounge",
      d: poly([1140, 738], [1228, 738], [1244, 802], [1140, 802]),
      at: [1190, 772],
    },
    {
      id: "stairs-se",
      kind: "other",
      label: "Stairs",
      d: poly([1186, 804], [1248, 804], [1262, 870], [1230, 873], [1230, 896], [1186, 896]),
      at: [1215, 840],
    },
    { id: "print-s", kind: "other", label: "Print", d: box(1060, 900, 1138, 948), at: [1099, 924] },
    { id: "lift", kind: "other", label: "Lift", d: box(925, 675, 953, 735), at: [939, 705] },
    {
      id: "stairs-core",
      kind: "other",
      label: "Stairs, lift",
      d: "M542,737 C580,735 612,750 630,773 L626,797 H565 V777 H542 Z",
      at: [588, 771],
    },
    { id: "meeting-w", kind: "other", label: "Meeting room", d: box(577, 678, 658, 730), at: [617, 704] },
    {
      id: "stairs-w",
      kind: "other",
      label: "Stairs",
      d: poly([338, 535], [430, 535], [430, 573], [467, 573], [467, 611], [358, 611]),
      at: [390, 575],
    },
    { id: "pantry-w", kind: "other", label: "", d: box(430, 535, 467, 573), at: [448, 554] },
    { id: "print-w", kind: "other", label: "Print", d: box(487, 562, 533, 612), at: [510, 587] },
    { id: "toilets-w", kind: "other", label: "Toilets", d: box(533, 610, 575, 650), at: [554, 630] },
    { id: "print-m", kind: "other", label: "Print", d: box(733, 562, 792, 612), at: [762, 587] },
    { id: "admin", kind: "other", label: "Administration", d: box(843, 563, 955, 657), at: [899, 610] },
    { id: "meeting-ne", kind: "other", label: "Meeting", d: box(987, 563, 1040, 658), at: [1013, 610] },
    { id: "lift-ne", kind: "other", label: "Lift", d: box(1040, 605, 1066, 640), at: [1053, 622] },
    { id: "pantry-ne", kind: "other", label: "Pantry", d: box(1066, 563, 1118, 600), at: [1092, 581] },
    { id: "toilets-ne", kind: "other", label: "Toilets", d: box(1066, 600, 1118, 658), at: [1092, 629] },
    {
      id: "stairs-e",
      kind: "other",
      label: "Stairs",
      d: poly([1177, 539], [1263, 539], [1230, 615], [1143, 615], [1143, 577], [1177, 577]),
      at: [1205, 580],
    },
  ],
};
