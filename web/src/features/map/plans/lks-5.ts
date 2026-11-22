import type { Plan } from "../floors";
import { box, poly } from "./draw";

// Traced from the library's own 2022 plan ("Find my project room"), which replaced the 2011 directory for this
// building; the project rooms are now 5-1 to 5-10. Pixels are of that plan scaled to 1200 high. Guessed: the curves of
// the west wing, and where the offices on the east side end behind the lifts, the toilets and the video room.
export const plan: Plan = {
  building: "lks",
  level: "5",
  slab:
    "M163,916 C163,800 168,700 180,600 C190,500 210,400 245,300 C280,200 340,120 430,92 C600,70 790,240 827,500 V518 H803 V553 H1005 V239 H1099 V115 C1099,106 1106,99 1118,98 " +
    "L1243,83 V110 L1467,115 V1118 H1237 V1169 L1092,1130 L1085,1162 L780,1090 V1052 H723 V1101 L695,1132 L573,1169 L578,1108 " +
    "H564 L562,1116 C520,1135 420,1170 334,1169 C290,1168 240,1140 208,1104 C190,1080 178,1045 175,1005 Z",
  spaces: [
    { id: "pr-5-4", kind: "pr", label: "5-4", d: poly([271, 961], [341, 961], [341, 1052], [255, 1052]), at: [302, 1007] },
    { id: "pr-5-3", kind: "pr", label: "5-3", d: box(341, 961, 421, 1052), at: [381, 1007] },
    { id: "pr-5-2", kind: "pr", label: "5-2", d: box(421, 961, 501, 1052), at: [461, 1007] },
    { id: "pr-5-1", kind: "pr", label: "5-1", d: box(501, 961, 581, 1052), at: [541, 1007] },
    { id: "pr-5-7", kind: "pr", label: "5-7", d: box(516, 449, 578, 520), at: [547, 485] },
    { id: "pr-5-6", kind: "pr", label: "5-6", d: box(516, 520, 578, 595), at: [547, 558] },
    { id: "pr-5-5", kind: "pr", label: "5-5", d: box(516, 595, 578, 652), at: [547, 623] },
    { id: "pr-5-10", kind: "pr", label: "5-10", d: box(1010, 241, 1099, 319), at: [1054, 280] },
    { id: "pr-5-9", kind: "pr", label: "5-9", d: box(1010, 319, 1099, 415), at: [1054, 367] },
    { id: "pr-5-8", kind: "pr", label: "5-8", d: box(1010, 415, 1099, 476), at: [1054, 446] },
    { id: "pgr", kind: "other", label: "PGR collab space", d: box(1010, 476, 1099, 540), at: [1054, 508] },
    { id: "stairs-n", kind: "other", label: "Stairs", d: poly([412, 112], [560, 128], [640, 190], [600, 235], [412, 235]), at: [500, 175] },
    { id: "block", kind: "other", label: "", d: poly([578, 405], [680, 405], [680, 553], [957, 553], [957, 612], [730, 612], [730, 652], [578, 652]), at: [630, 520] },
    { id: "labs", kind: "other", label: "Learning labs", d: poly([516, 652], [730, 652], [730, 612], [957, 612], [957, 778], [516, 778]), at: [740, 715] },
    { id: "stairs-ne", kind: "other", label: "Stairs", d: poly([1101, 115], [1118, 100], [1241, 86], [1239, 237], [1101, 237]), at: [1170, 170] },
    { id: "lifts-e", kind: "other", label: "Lifts", d: box(1120, 660, 1228, 778), at: [1174, 719] },
    {
      id: "offices",
      kind: "other",
      label: "Offices",
      d: poly([1170, 237], [1239, 237], [1241, 112], [1465, 117], [1465, 1116], [1326, 1116], [1326, 990], [1238, 990], [1238, 895], [1280, 895], [1280, 660], [1170, 660]),
      at: [1370, 600],
    },
    { id: "toilet-w", kind: "other", label: "Toilet", d: poly([583, 890], [681, 890], [681, 935], [719, 935], [719, 989], [583, 989]), at: [630, 940] },
    { id: "stairs-sw", kind: "other", label: "Stairs", d: poly([583, 990], [721, 990], [721, 1100], [695, 1130], [576, 1166], [578, 1108], [583, 1108]), at: [650, 1045] },
    { id: "lift", kind: "other", label: "Lift", d: box(754, 858, 860, 912), at: [807, 885] },
    { id: "stairs-mid", kind: "other", label: "Stairs", d: poly([860, 858], [1000, 858], [958, 1019], [860, 1019]), at: [912, 940] },
    { id: "lounge-2", kind: "other", label: "Graduate lounge 2", d: poly([1000, 858], [1094, 858], [1094, 1127], [937, 1114]), at: [1040, 1000] },
    { id: "toilet-e", kind: "other", label: "Toilet", d: box(1147, 858, 1238, 990), at: [1192, 924] },
    { id: "stairs-se", kind: "other", label: "Stairs", d: poly([1094, 990], [1238, 990], [1237, 1166], [1094, 1131]), at: [1165, 1060] },
    { id: "video", kind: "other", label: "Video room", d: box(1238, 990, 1326, 1116), at: [1282, 1053] },
  ],
};
