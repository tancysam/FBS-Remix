// Guessed: how each row of group study rooms is divided (evenly, around the chips), how the three rooms in the
// east block are stacked (in bands, following the chips), where the diagonal classroom band is cut in two, and
// that the curved stairs and lift block is one space. The printing room is only an icon on the corridor, so it has no block.
import type { Plan } from "../floors";
import { box, poly } from "./draw";

export const plan: Plan = {
  building: "soe",
  level: "2",
  slab:
    "M312,506 H355 V493 C355,455 388,425 429,425 C470,425 503,455 503,493 H533 C533,448 584,412 646,412 C708,412 758,448 758,493 " +
    "H787 C787,449 837,413 899,413 C961,413 1011,449 1011,493 H1039 C1039,458 1073,429 1113,429 C1153,429 1187,458 1187,493 " +
    "V509 H1232 L1207,587 H1168 V630 H1138 V700 H1158 V699 L1178,693 L1207,772 L1228,843 H1182 " +
    "C1182,893 1148,924 1110,924 C1072,924 1038,893 1038,855 H1007 C1007,901 957,938 896,938 C835,938 784,901 784,855 H755 " +
    "C755,893 724,924 686,924 C648,924 617,893 617,855 L615,841 C603,870 580,893 547,912 C535,916 523,919 510,919 " +
    "C451,919 403,871 403,812 C403,784 414,762 432,742 C440,734 450,725 460,717 L433,688 C410,670 402,650 402,633 V585 H340 Z",
  voids: ["M628,628 H758 V616 H782 V628 H889 V723 H782 V735 H758 V723 H628 Z"],
  spaces: [
    { id: "sr-2-5", kind: "sr", label: "2-5", d: "M355,506 V493 C355,455 388,425 429,425 C470,425 503,455 503,493 V536 H441 V547 H402 V506 Z", at: [440, 480] },
    { id: "sr-2-6", kind: "sr", label: "2-6", d: "M533,537 V493 C533,448 584,412 646,412 V537 Z", at: [590, 480] },
    { id: "sr-2-7", kind: "sr", label: "2-7", d: "M646,537 V412 C708,412 758,448 758,493 V537 Z", at: [702, 480] },
    { id: "sr-2-8", kind: "sr", label: "2-8", d: "M787,537 V493 C787,449 837,413 899,413 V537 Z", at: [845, 480] },
    { id: "sr-2-9", kind: "sr", label: "2-9", d: "M899,537 V413 C961,413 1011,449 1011,493 V537 Z", at: [955, 480] },
    {
      id: "sr-2-10",
      kind: "sr",
      label: "2-10",
      d: "M1039,537 V493 C1039,458 1073,429 1113,429 C1153,429 1187,458 1187,493 V509 H1138 V537 Z",
      at: [1105, 485],
    },
    { id: "sr-2-4", kind: "sr", label: "2-4", d: "M617,823 H755 V855 C755,893 724,924 686,924 C648,924 617,893 617,855 Z", at: [686, 868] },
    { id: "sr-2-3", kind: "sr", label: "2-3", d: "M784,823 H896 V938 C835,938 784,901 784,855 Z", at: [840, 868] },
    { id: "sr-2-2", kind: "sr", label: "2-2", d: "M896,823 H1007 V855 C1007,901 957,938 896,938 Z", at: [952, 868] },
    {
      id: "sr-2-1",
      kind: "sr",
      label: "2-1",
      d: "M1038,823 H1101 V807 H1137 V843 H1182 C1182,893 1148,924 1110,924 C1072,924 1038,893 1038,855 Z",
      at: [1110, 872],
    },
    { id: "gsr-2-17", kind: "gsr", label: "2-17", d: box(604, 557, 659, 613), at: [631, 585] },
    { id: "gsr-2-16", kind: "gsr", label: "2-16", d: box(659, 557, 714, 613), at: [686, 585] },
    { id: "gsr-2-15", kind: "gsr", label: "2-15", d: box(714, 557, 769, 613), at: [741, 585] },
    { id: "gsr-2-14", kind: "gsr", label: "2-14", d: box(769, 557, 824, 613), at: [796, 585] },
    { id: "gsr-2-13", kind: "gsr", label: "2-13", d: box(824, 557, 879, 613), at: [851, 585] },
    { id: "gsr-2-12", kind: "gsr", label: "2-12", d: box(879, 557, 934, 613), at: [906, 585] },
    { id: "gsr-2-9", kind: "gsr", label: "2-9", d: box(660, 739, 707, 797), at: [683, 768] },
    { id: "gsr-2-8", kind: "gsr", label: "2-8", d: box(707, 739, 753, 797), at: [730, 768] },
    { id: "gsr-2-7", kind: "gsr", label: "2-7", d: box(753, 739, 800, 797), at: [776, 768] },
    { id: "gsr-2-6", kind: "gsr", label: "2-6", d: box(800, 739, 847, 797), at: [823, 768] },
    { id: "gsr-2-5", kind: "gsr", label: "2-5", d: box(847, 739, 893, 797), at: [870, 768] },
    { id: "gsr-2-4", kind: "gsr", label: "2-4", d: box(893, 739, 940, 797), at: [916, 768] },
    { id: "gsr-2-10", kind: "gsr", label: "2-10", d: box(402, 547, 441, 630), at: [421, 592] },
    { id: "gsr-2-11", kind: "gsr", label: "2-11", d: box(1103, 587, 1168, 630), at: [1135, 609] },
    { id: "gsr-2-1", kind: "gsr", label: "2-1", d: poly([1088, 700], [1180, 700], [1190, 727], [1088, 727]), at: [1134, 713] },
    { id: "gsr-2-2", kind: "gsr", label: "2-2", d: poly([1088, 727], [1190, 727], [1200, 754], [1088, 754]), at: [1139, 740] },
    { id: "gsr-2-3", kind: "gsr", label: "2-3", d: poly([1088, 754], [1200, 754], [1209, 781], [1088, 781]), at: [1144, 767] },
    {
      id: "cr-2-2",
      kind: "cr",
      label: "2-2",
      d: "M432,742 L524,792 L478,873 L406,832 C404,826 403,819 403,812 C403,784 414,762 432,742 Z",
      at: [455, 805],
    },
    { id: "cr-2-1", kind: "cr", label: "2-1", d: "M524,792 L615,841 C603,870 580,893 547,912 L478,873 Z", at: [550, 855] },
    {
      id: "crescent",
      kind: "other",
      label: "Stairs, lift",
      d: "M433,688 C455,672 480,666 510,666 C570,666 640,715 655,783 H615 L610,764 H577 C565,745 540,733 527,732 H512 V707 H490 L460,717 Z",
      at: [558, 700],
    },
    { id: "stairs-nw", kind: "other", label: "Stairs", d: poly([312, 506], [402, 506], [402, 585], [340, 585]), at: [366, 546] },
    { id: "toilets-nw", kind: "other", label: "Toilets", d: box(458, 571, 592, 628), at: [525, 600] },
    { id: "stairs-ne", kind: "other", label: "Stairs", d: poly([1138, 509], [1232, 509], [1207, 587], [1103, 587], [1103, 551], [1138, 551]), at: [1176, 548] },
    { id: "core", kind: "other", label: "Toilets, lift", d: box(949, 572, 1081, 630), at: [1015, 601] },
    { id: "lift-lobby", kind: "other", label: "Lift", d: box(891, 646, 919, 706), at: [905, 676] },
    { id: "escalator", kind: "other", label: "Escalator", d: box(967, 658, 1085, 694), at: [1026, 676] },
    { id: "toilets-s", kind: "other", label: "Toilets", d: box(947, 723, 1080, 781), at: [1013, 752] },
    {
      id: "stairs-se",
      kind: "other",
      label: "Stairs",
      d: poly([1101, 781], [1209, 781], [1228, 843], [1137, 843], [1137, 807], [1101, 807]),
      at: [1170, 811],
    },
  ],
};
