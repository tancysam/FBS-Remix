import type { Plan } from "../floors";
import { box, poly } from "./draw";

/*
 * Guessed: the sign shows no walls between rooms. The pale mass west of the lifts is divided into the auditorium,
 * the toilets, seminar room 2-2, stairs and group study rooms 2-5 and 2-6 along the labels. The green V inside it
 * is drawn as a void. The three seminar rooms on the east lobes take the upper lobe (2-3) and the lower lobe cut
 * in half (2-4, 2-5). The south-west group study rooms 2-1 to 2-4 and the south ones 2-8, 2-9 and the classroom
 * are stacked along their chips.
 */

export const plan: Plan = {
  building: "soa",
  level: "2",
  slab:
    "M407,422 L483,402 V393 H1130 C1200,395 1252,430 1252,500 V994 H1134 V950 H1190 V873 C1190,895 1140,915 1100,917 " +
    "V1017 L1096,1018 L1018,985 V964 L957,927 V780 H864 V885 L824,876 L800,870 L740,853 L708,832 L667,803 L623,775 " +
    "L620,750 L627,708 L595,752 L567,733 V665 L550,687 L520,700 L480,693 L440,657 L397,593 L367,553 L348,507 " +
    "L353,475 L363,462 L353,450 Z",
  voids: [poly([572, 477], [645, 477], [650, 489], [627, 519], [603, 516])],
  spaces: [
    {
      id: "auditorium",
      kind: "other",
      label: "Auditorium",
      d: poly(
        [353, 450], [407, 422], [430, 418], [500, 415], [600, 416], [600, 477], [572, 477], [603, 516], [627, 519],
        [608, 587], [593, 587], [587, 613], [580, 633], [567, 665], [550, 687], [520, 700], [480, 693], [440, 657],
        [397, 593], [367, 553], [348, 507], [353, 475], [363, 462],
      ),
      at: [480, 550],
    },
    { id: "toilets-nw", kind: "other", label: "Toilets", d: poly([600, 416], [660, 418], [660, 477], [600, 477]), at: [630, 448] },
    {
      id: "sr-2-2",
      kind: "sr",
      label: "2-2",
      d:
        "M660,418 L697,420 V443 H712 L713,423 L733,429 V632 H707 C676,634 640,612 623,587 L608,587 L627,519 L650,489 " +
        "L645,477 L660,477 Z",
      at: [690, 520],
    },
    { id: "stairs-n", kind: "other", label: "Stairs", d: poly([733, 429], [783, 442], [783, 512], [733, 512]), at: [758, 487] },
    { id: "lift-n", kind: "other", label: "Lift", d: box(733, 512, 783, 559), at: [758, 537] },
    {
      id: "gsr-2-5",
      kind: "gsr",
      label: "2-5",
      d: poly([783, 442], [848, 457], [848, 493], [829, 493], [829, 559], [783, 559]),
      at: [806, 523],
    },
    {
      id: "gsr-2-6",
      kind: "gsr",
      label: "2-6",
      d: poly([848, 457], [886, 484], [886, 510], [880, 552], [848, 552]),
      at: [865, 520],
    },
    { id: "gsr-2-7", kind: "gsr", label: "2-7", d: poly([949, 459], [1040, 455], [1040, 520], [949, 520]), at: [995, 500] },
    {
      id: "stairs-ne",
      kind: "other",
      label: "Stairs",
      d: poly([1040, 455], [1111, 425], [1111, 520], [1089, 520], [1089, 566], [1040, 566]),
      at: [1070, 495],
    },
    { id: "print-ne", kind: "other", label: "Print", d: box(949, 520, 1040, 566), at: [995, 543] },
    {
      id: "sr-2-3",
      kind: "sr",
      label: "2-3",
      d: "M1089,520 H1111 V476 C1150,478 1200,500 1205,552 C1210,600 1160,640 1123,643 H1089 Z",
      at: [1150, 560],
    },
    {
      id: "sr-2-4",
      kind: "sr",
      label: "2-4",
      d: "M1089,643 H1123 V665 C1160,667 1195,685 1199,740 L1198,772 H1089 Z",
      at: [1148, 718],
    },
    {
      id: "sr-2-5",
      kind: "sr",
      label: "2-5",
      d: "M1089,772 H1198 L1193,824 L1190,873 C1190,895 1140,915 1100,917 H1089 Z",
      at: [1145, 845],
    },
    { id: "toilets-w", kind: "other", label: "Toilets", d: box(786, 590, 849, 717), at: [817, 655] },
    { id: "escalator", kind: "other", label: "Escalator", d: box(893, 583, 930, 691), at: [911, 637] },
    { id: "toilets-e", kind: "other", label: "Toilets", d: box(974, 590, 1038, 717), at: [1006, 655] },
    { id: "lift-s", kind: "other", label: "Lift", d: box(880, 743, 941, 780), at: [910, 762] },
    { id: "stairs-sw1", kind: "other", label: "Stairs", d: poly([567, 665], [627, 665], [627, 708], [595, 752], [567, 733]), at: [595, 699] },
    {
      id: "sr-2-1",
      kind: "sr",
      label: "2-1",
      d: "M627,665 L650,683 L703,667 H737 V778 H708 V832 L667,803 L623,775 L620,750 L627,708 Z",
      at: [678, 770],
    },
    {
      id: "stairs-sw2",
      kind: "other",
      label: "Stairs",
      d: poly([708, 778], [767, 778], [767, 790], [775, 790], [775, 863], [740, 853], [708, 832]),
      at: [745, 815],
    },
    { id: "gsr-2-4", kind: "gsr", label: "2-4", d: box(767, 745, 845, 790), at: [806, 775] },
    {
      id: "gsr-2-3",
      kind: "gsr",
      label: "2-3",
      d: poly([775, 790], [845, 790], [845, 810], [827, 810], [827, 830], [775, 830]),
      at: [805, 820],
    },
    { id: "gsr-2-2", kind: "gsr", label: "2-2", d: poly([775, 830], [824, 830], [824, 876], [800, 870], [775, 863]), at: [800, 848] },
    { id: "gsr-2-1", kind: "gsr", label: "2-1", d: poly([824, 830], [864, 830], [864, 885], [824, 876]), at: [846, 852] },
    { id: "gsr-2-9", kind: "gsr", label: "2-9", d: box(957, 777, 1008, 829), at: [982, 805] },
    {
      id: "gsr-2-8",
      kind: "gsr",
      label: "2-8",
      d: poly([957, 829], [1008, 829], [1008, 843], [1018, 843], [1018, 894], [957, 894]),
      at: [985, 862],
    },
    { id: "cr-2-1", kind: "cr", label: "2-1", d: poly([957, 894], [1018, 894], [1018, 964], [957, 927]), at: [988, 920] },
    {
      id: "stairs-s",
      kind: "other",
      label: "Stairs",
      d: poly([1018, 876], [1087, 876], [1087, 917], [1100, 917], [1100, 1017], [1096, 1018], [1018, 985], [1018, 964], [1018, 894]),
      at: [1058, 945],
    },
  ],
};
