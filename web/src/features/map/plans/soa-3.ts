import type { Plan } from "../floors";
import { box, poly } from "./draw";

/*
 * Guessed: the sign shows no walls between rooms. The north block of group study rooms 3-2 and 3-3 is cut at the
 * green notch, with the printing room taking the lower half of the east part. Group study rooms 3-4 to 3-6 are
 * stacked in bands across one block. 3-8 to 3-10 are three equal bands. The east lobes are cut at their pinches:
 * 3-3 takes the upper lobe, and the lower lobe is split in half between 3-4 and 3-5. The pale block above seminar
 * room 3-2 has no label and is drawn without one.
 */

export const plan: Plan = {
  building: "soa",
  level: "3",
  slab:
    "M370,362 L428,341 L443,372 L477,366 L568,364 V325 L703,331 L723,337 V373 H742 V333 H828 L837,332 L923,355 " +
    "L975,365 L1030,370 V405 H1068 V363 L1100,342 L1165,330 V383 C1200,383 1245,396 1267,420 " +
    "C1283,445 1280,490 1258,522 L1230,562 C1236,575 1262,600 1273,617 C1282,630 1287,645 1287,660 V740 " +
    "C1287,775 1277,797 1263,807 L1253,813 C1245,830 1225,850 1200,857 H1163 V970 L1075,933 V900 L1019,877 V683 " +
    "H987 V717 H920 V683 H888 V820 L833,798 H800 V818 L750,783 L680,733 C665,720 652,705 650,690 V640 L618,687 " +
    "L583,623 L573,612 C560,625 520,630 490,617 C455,600 420,550 395,507 C375,470 360,440 363,420 " +
    "C366,400 372,392 380,388 Z",
  spaces: [
    {
      id: "auditorium",
      kind: "other",
      label: "Auditorium",
      d:
        "M370,362 L428,341 L443,372 L477,366 L568,364 L627,435 L619,490 L598,553 L573,612 C560,625 520,630 490,617 " +
        "C455,600 420,550 395,507 C375,470 360,440 363,420 C366,400 372,392 380,388 Z",
      at: [480, 480],
    },
    {
      id: "block-nw",
      kind: "other",
      label: "",
      d: poly([568, 364], [568, 325], [703, 331], [723, 337], [723, 380], [690, 393], [665, 413], [650, 437], [627, 435]),
      at: [640, 375],
    },
    {
      id: "sr-3-2",
      kind: "sr",
      label: "3-2",
      d: "M650,437 C660,412 690,393 723,380 V373 H742 V445 H756 V562 H742 C702,560 662,535 649,497 C643,478 645,455 650,437 Z",
      at: [705, 520],
    },
    {
      id: "stairs-w",
      kind: "other",
      label: "Stairs",
      d: "M573,612 L630,620 L650,593 L675,610 C662,620 651,630 650,640 L618,687 L583,623 Z",
      at: [615, 648],
    },
    {
      id: "sr-3-1",
      kind: "sr",
      label: "3-1",
      d: "M675,610 C700,598 735,593 757,593 V712 H750 V783 L680,733 C665,720 652,705 650,690 V640 C651,630 662,620 675,610 Z",
      at: [708, 645],
    },
    {
      id: "stairs-s",
      kind: "other",
      label: "Stairs",
      d: poly([750, 712], [788, 712], [788, 673], [832, 673], [832, 798], [800, 798], [800, 818], [750, 783]),
      at: [800, 745],
    },
    { id: "gsr-3-1", kind: "gsr", label: "3-1", d: poly([833, 737], [888, 737], [888, 820], [833, 798]), at: [860, 775] },
    {
      id: "stairs-n",
      kind: "other",
      label: "Stairs",
      d: poly([742, 333], [828, 333], [828, 408], [865, 408], [865, 430], [780, 430], [780, 445], [742, 445]),
      at: [785, 385],
    },
    { id: "lift-n", kind: "other", label: "Lift", d: box(780, 430, 865, 472), at: [822, 452] },
    {
      id: "gsr-3-2",
      kind: "gsr",
      label: "3-2",
      d: poly([828, 333], [837, 332], [883, 344], [883, 408], [828, 408]),
      at: [858, 372],
    },
    { id: "gsr-3-3", kind: "gsr", label: "3-3", d: poly([883, 344], [923, 355], [923, 392], [883, 392]), at: [903, 372] },
    { id: "print-n", kind: "other", label: "Print", d: box(883, 392, 923, 450), at: [903, 421] },
    { id: "gsr-3-4", kind: "gsr", label: "3-4", d: poly([975, 365], [1030, 370], [1030, 410], [975, 410]), at: [1002, 389] },
    {
      id: "gsr-3-5",
      kind: "gsr",
      label: "3-5",
      d: poly([975, 410], [1068, 410], [1068, 446], [975, 446]),
      at: [1021, 428],
    },
    { id: "gsr-3-6", kind: "gsr", label: "3-6", d: box(1010, 446, 1068, 490), at: [1039, 468] },
    {
      id: "stairs-ne",
      kind: "other",
      label: "Stairs",
      d: poly([1068, 363], [1100, 342], [1165, 330], [1165, 433], [1127, 433], [1127, 473], [1068, 473]),
      at: [1118, 400],
    },
    {
      id: "sr-3-3",
      kind: "sr",
      label: "3-3",
      d:
        "M1165,383 C1200,383 1245,396 1267,420 C1283,445 1280,490 1258,522 L1230,562 H1158 V473 H1127 V433 H1165 Z",
      at: [1215, 420],
    },
    {
      id: "sr-3-4",
      kind: "sr",
      label: "3-4",
      d: "M1158,562 H1230 C1236,575 1262,600 1273,617 C1282,630 1287,645 1287,660 V713 H1158 Z",
      at: [1222, 600],
    },
    {
      id: "sr-3-5",
      kind: "sr",
      label: "3-5",
      d:
        "M1158,713 H1287 V740 C1287,775 1277,797 1263,807 L1253,813 C1245,830 1225,850 1200,857 H1128 V813 H1158 Z",
      at: [1222, 755],
    },
    { id: "toilets-w", kind: "other", label: "Toilets", d: box(817, 502, 883, 643), at: [850, 572] },
    { id: "escalator", kind: "other", label: "Escalator", d: box(932, 502, 972, 610), at: [952, 556] },
    { id: "toilets-e", kind: "other", label: "Toilets", d: box(1023, 502, 1089, 642), at: [1056, 572] },
    { id: "lift-s", kind: "other", label: "Lift", d: box(920, 683, 987, 717), at: [953, 700] },
    { id: "gsr-3-10", kind: "gsr", label: "3-10", d: box(1019, 668, 1083, 707), at: [1050, 688] },
    { id: "gsr-3-9", kind: "gsr", label: "3-9", d: box(1019, 707, 1083, 747), at: [1050, 727] },
    { id: "gsr-3-8", kind: "gsr", label: "3-8", d: box(1019, 747, 1083, 787), at: [1050, 767] },
    { id: "gsr-3-7", kind: "gsr", label: "3-7", d: poly([1019, 813], [1075, 813], [1075, 900], [1019, 877]), at: [1047, 850] },
    {
      id: "stairs-se",
      kind: "other",
      label: "Stairs",
      d: poly([1075, 813], [1128, 813], [1128, 857], [1163, 857], [1163, 970], [1075, 933]),
      at: [1118, 890],
    },
  ],
};
