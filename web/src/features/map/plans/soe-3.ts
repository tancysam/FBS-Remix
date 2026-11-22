// Guessed: where the seminar room lobes are divided (at the notches, or halfway between two chips), how the group
// study rooms 3-14 to 3-17 and 3-4 to 3-7 and the east block 3-1 to 3-3 share their blocks, how the block around
// 3-8 to 3-10 is cut, and the unnamed block beside classroom 3-3. The sign shows a stair icon outside the building
// next to 3-11 and a printing room icon on the east block; neither has a block of its own.
import type { Plan } from "../floors";
import { box, poly } from "./draw";

export const plan: Plan = {
  building: "soe",
  level: "3",
  slab:
    "M273,462 H321 V450 C321,410 355,381 400,381 C440,381 465,402 473,420 H525 C536,390 572,366 640,365 C700,365 745,392 757,419 " +
    "H812 C822,390 860,365 928,363 C990,363 1030,385 1047,419 H1100 C1104,398 1130,377 1173,377 C1215,377 1258,410 1260,458 " +
    "V460 H1313 L1280,541 H1238 V584 H1265 L1322,730 H1287 L1307,803 H1253 V823 C1253,860 1215,886 1173,886 C1140,886 1108,870 1100,855 " +
    "H1037 C1020,880 990,898 926,898 C872,898 830,880 815,851 H750 C745,868 720,881 687,881 C648,881 618,853 609,819 " +
    "C593,846 547,875 497,875 C485,875 473,874 463,871 C425,872 385,835 377,775 L378,752 L352,758 C348,715 375,672 415,652 " +
    "L388,627 C380,617 376,606 375,584 V541 H298 Z",
  voids: ["M624,584 H951 V597 H917 V669 H951 V680 H624 Z"],
  spaces: [
    {
      id: "sr-3-5",
      kind: "sr",
      label: "3-5",
      d: "M321,462 V450 C321,410 355,381 400,381 C440,381 465,402 473,420 H499 V492 H414 V503 H375 V462 Z",
      at: [405, 430],
    },
    { id: "sr-3-6", kind: "sr", label: "3-6", d: "M499,420 H525 C536,390 572,366 640,365 V492 H499 Z", at: [570, 430] },
    { id: "sr-3-7", kind: "sr", label: "3-7", d: "M640,365 C700,365 745,392 757,419 H785 V492 H640 Z", at: [715, 430] },
    { id: "sr-3-8", kind: "sr", label: "3-8", d: "M785,419 H812 C822,390 860,365 928,363 V492 H785 Z", at: [855, 430] },
    { id: "sr-3-9", kind: "sr", label: "3-9", d: "M928,363 C990,363 1030,385 1047,419 H1073 V492 H928 Z", at: [995, 430] },
    {
      id: "sr-3-10",
      kind: "sr",
      label: "3-10",
      d: "M1073,419 H1100 C1104,398 1130,377 1173,377 C1215,377 1258,410 1260,458 V460 H1208 V541 H1163 V492 H1073 Z",
      at: [1170, 430],
    },
    {
      id: "sr-3-4",
      kind: "sr",
      label: "3-4",
      d: "M615,781 H783 V851 H750 C745,868 720,881 687,881 C648,881 618,853 609,819 C613,813 615,806 615,800 Z",
      at: [685, 848],
    },
    { id: "sr-3-3", kind: "sr", label: "3-3", d: "M783,781 H926 V898 C872,898 830,880 815,851 H783 Z", at: [855, 850] },
    { id: "sr-3-2", kind: "sr", label: "3-2", d: "M926,781 H1068 V855 H1037 C1020,880 990,898 926,898 Z", at: [998, 850] },
    {
      id: "sr-3-1",
      kind: "sr",
      label: "3-1",
      d: "M1068,781 H1163 V767 H1203 V803 H1253 V823 C1253,860 1215,886 1173,886 C1140,886 1108,870 1100,855 H1068 Z",
      at: [1170, 850],
    },
    { id: "gsr-3-12", kind: "gsr", label: "3-12", d: box(375, 503, 414, 584), at: [394, 560] },
    { id: "gsr-3-13", kind: "gsr", label: "3-13", d: box(581, 519, 685, 584), at: [620, 550] },
    { id: "cr-3-5", kind: "cr", label: "3-5", d: box(685, 519, 772, 584), at: [728, 560] },
    { id: "cr-3-4", kind: "cr", label: "3-4", d: box(772, 519, 859, 584), at: [815, 560] },
    { id: "gsr-3-17", kind: "gsr", label: "3-17", d: box(859, 519, 911, 584), at: [885, 551] },
    { id: "gsr-3-16", kind: "gsr", label: "3-16", d: box(911, 519, 963, 584), at: [937, 551] },
    { id: "gsr-3-15", kind: "gsr", label: "3-15", d: box(963, 519, 1021, 561), at: [992, 540] },
    { id: "gsr-3-14", kind: "gsr", label: "3-14", d: box(963, 561, 1021, 606), at: [992, 583] },
    { id: "gsr-3-18", kind: "gsr", label: "3-18", d: box(1163, 541, 1238, 584), at: [1200, 563] },
    {
      id: "gsr-3-1",
      kind: "gsr",
      label: "3-1",
      d: poly([1229, 626], [1281, 626], [1300, 674], [1229, 674]),
      at: [1258, 650],
    },
    {
      id: "gsr-3-2",
      kind: "gsr",
      label: "3-2",
      d: poly([1229, 674], [1300, 674], [1322, 730], [1215, 730], [1215, 683], [1229, 683]),
      at: [1262, 703],
    },
    { id: "gsr-3-3", kind: "gsr", label: "3-3", d: box(1163, 683, 1215, 730), at: [1189, 706] },
    { id: "gsr-3-10", kind: "gsr", label: "3-10", d: "M497,662 H535 V660 H624 V680 H646 V705 H580 C555,678 520,664 497,662 Z", at: [595, 685] },
    { id: "gsr-3-9", kind: "gsr", label: "3-9", d: poly([580, 705], [646, 705], [646, 741], [567, 741], [567, 720]), at: [610, 725] },
    { id: "gsr-3-8", kind: "gsr", label: "3-8", d: box(646, 680, 691, 741), at: [668, 710] },
    { id: "gsr-3-7", kind: "gsr", label: "3-7", d: box(863, 680, 915, 741), at: [889, 710] },
    { id: "gsr-3-6", kind: "gsr", label: "3-6", d: box(915, 680, 967, 741), at: [941, 710] },
    { id: "gsr-3-5", kind: "gsr", label: "3-5", d: box(967, 700, 1025, 743), at: [996, 721] },
    { id: "gsr-3-4", kind: "gsr", label: "3-4", d: box(967, 657, 1025, 700), at: [996, 678] },
    {
      id: "gsr-3-11",
      kind: "gsr",
      label: "3-11",
      d: "M352,758 C348,715 375,672 415,652 L438,673 C451,665 463,663 475,663 V713 H395 L387,735 L378,752 Z",
      at: [440, 692],
    },
    {
      id: "cr-3-3",
      kind: "cr",
      label: "3-3",
      d: "M530,762 H615 V800 C615,806 613,813 609,819 C593,846 547,875 497,875 C485,875 473,874 463,871 V813 Z",
      at: [545, 825],
    },
    {
      id: "block-sw",
      kind: "other",
      label: "",
      d: "M387,735 H503 L530,762 L463,813 V871 C425,872 385,835 377,775 L378,752 Z",
      at: [430, 800],
    },
    { id: "stairs-nw", kind: "other", label: "Stairs", d: poly([273, 462], [375, 462], [375, 541], [298, 541]), at: [332, 502] },
    { id: "stairs-ne", kind: "other", label: "Stairs", d: poly([1208, 460], [1313, 460], [1280, 541], [1208, 541]), at: [1252, 500] },
    {
      id: "stairs-e",
      kind: "other",
      label: "Stairs",
      d: poly([1163, 730], [1287, 730], [1307, 803], [1203, 803], [1203, 767], [1163, 767]),
      at: [1245, 770],
    },
    { id: "stairs-w", kind: "other", label: "Stairs, lift", d: "M497,662 C520,664 555,678 580,705 L567,720 H548 V705 H497 Z", at: [525, 692] },
    { id: "toilets-nw", kind: "other", label: "Toilets", d: box(435, 527, 580, 584), at: [507, 555] },
    { id: "core", kind: "other", label: "Toilets, lift", d: box(1027, 526, 1139, 584), at: [1083, 555] },
    { id: "lift-lobby", kind: "other", label: "Lift", d: box(917, 597, 951, 669), at: [934, 633] },
    { id: "escalator", kind: "other", label: "Escalator", d: box(1008, 616, 1143, 651), at: [1075, 633] },
    { id: "toilets-s", kind: "other", label: "Toilets", d: box(1031, 682, 1136, 739), at: [1083, 710] },
    { id: "bsi-lab-2", kind: "other", label: "BSI lab 2", d: box(691, 680, 777, 741), at: [734, 710] },
    { id: "bsi-lab-1", kind: "other", label: "BSI lab 1", d: box(777, 680, 863, 741), at: [820, 710] },
  ],
};
