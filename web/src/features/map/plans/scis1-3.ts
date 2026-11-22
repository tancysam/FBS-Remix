import type { Plan } from "../floors";
import { box, poly } from "./draw";

/*
 * Guessed: the sign shows no walls between rooms. The two end seminar rooms and the middle pair are given the
 * strip under their lobes (cut at the pinch between lobes); the middle lobe is split in half. The classroom block
 * is split in two at its middle and the group study block 3-5 / 3-6 in two vertical halves. Group study room 3-4 is
 * given the whole block with the words "Group Study Rooms", since its chip is at one end. The research labs ring
 * and the labs and meeting room block are each drawn as one block.
 */

export const plan: Plan = {
  building: "scis1",
  level: "3",
  slab:
    "M387,311 H1283 V448 H1328 L1227,560 H1175 V618 H813 V639 H864 V716 H822 V731 C890,740 950,770 957,813 " +
    "C957,840 950,855 936,861 C910,895 860,930 820,980 C770,1035 710,1085 650,1105 C600,1115 560,1100 512,1071 " +
    "C480,1050 455,1025 449,1000 L447,899 H384 L407,800 V650 L372,548 L379,447 H387 Z",
  spaces: [
    { id: "sr-3-1", kind: "sr", label: "3-1", d: "M438,447 V426 C438,291 640,291 640,426 H658 V469 H500 V447 Z", at: [539, 385] },
    { id: "sr-3-2", kind: "sr", label: "3-2", d: "M658,469 V426 H677 C677,366 749,316 837,316 V469 Z", at: [757, 395] },
    { id: "sr-3-3", kind: "sr", label: "3-3", d: "M837,469 V316 C925,316 997,366 997,426 H1013 V469 Z", at: [917, 395] },
    { id: "sr-3-4", kind: "sr", label: "3-4", d: "M1013,469 V426 H1030 C1030,294 1229,294 1229,427 V448 H1168 V469 Z", at: [1129, 390] },
    { id: "cr-3-2", kind: "cr", label: "3-2", d: box(766, 512, 861, 603), at: [813, 580] },
    { id: "cr-3-1", kind: "cr", label: "3-1", d: box(861, 512, 957, 603), at: [909, 580] },
    { id: "gsr-3-5", kind: "gsr", label: "3-5", d: box(957, 512, 1018, 603), at: [987, 580] },
    { id: "gsr-3-6", kind: "gsr", label: "3-6", d: box(1018, 512, 1063, 603), at: [1040, 580] },
    { id: "gsr-3-4", kind: "gsr", label: "3-4", d: poly([372, 548], [503, 548], [503, 600], [390, 600]), at: [450, 574] },
    { id: "gsr-3-3", kind: "gsr", label: "3-3", d: poly([390, 600], [490, 600], [490, 636], [402, 636]), at: [446, 618] },
    { id: "gsr-3-2", kind: "gsr", label: "3-2", d: poly([402, 636], [490, 636], [490, 672], [414, 672]), at: [452, 654] },
    { id: "gsr-3-1", kind: "gsr", label: "3-1", d: box(469, 736, 550, 800), at: [509, 774] },
    { id: "stairs-nw", kind: "other", label: "Stairs", d: poly([379, 447], [500, 447], [500, 486], [548, 486], [548, 548], [372, 548]), at: [450, 505] },
    { id: "stairs-ne", kind: "other", label: "Stairs", d: poly([1168, 448], [1328, 448], [1227, 560], [1123, 560], [1123, 493], [1168, 493]), at: [1215, 505] },
    {
      id: "stairs-sw",
      kind: "other",
      label: "Stairs",
      d: poly([407, 800], [550, 800], [550, 850], [509, 850], [509, 899], [384, 899]),
      at: [465, 835],
    },
    { id: "pantry", kind: "other", label: "Pantry", d: box(509, 850, 550, 899), at: [530, 875] },
    { id: "print-n", kind: "other", label: "Print", d: box(503, 548, 548, 600), at: [526, 574] },
    {
      id: "core",
      kind: "other",
      label: "Toilets, lift",
      d: poly([577, 527], [766, 527], [766, 603], [700, 603], [700, 582], [652, 582], [652, 603], [577, 603]),
      at: [622, 550],
    },
    { id: "escalator", kind: "other", label: "Escalator", d: box(585, 660, 735, 699), at: [660, 680] },
    { id: "lift", kind: "other", label: "Lift", d: box(813, 639, 864, 716), at: [838, 678] },
    { id: "toilets-print", kind: "other", label: "Toilets, print", d: box(579, 745, 737, 818), at: [658, 782] },
    {
      id: "labs-centre",
      kind: "other",
      label: "Labs, meeting room",
      d: poly([580, 818], [736, 818], [775, 856], [632, 975], [580, 921]),
      at: [665, 880],
    },
    {
      id: "labs-ring",
      kind: "other",
      label: "Research labs",
      d:
        "M768,743 H822 V731 C890,740 950,770 957,813 C957,840 950,855 936,861 C910,895 860,930 820,980 " +
        "C770,1035 710,1085 650,1105 C600,1115 560,1100 512,1071 C480,1050 455,1025 449,1000 L447,899 H552 V902 " +
        "L634,1022 L848,824 V809 H768 Z",
      at: [735, 1010],
    },
  ],
};
