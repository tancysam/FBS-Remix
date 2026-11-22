import type { CoBooker } from "../../lib/api";
import type { Selection } from "../board/model";

export interface BookingFields {
  purpose: string;
  useType: string;
  bookingUsage: string;
  courseCode: string;
  people: CoBooker[];
  invite: boolean;
}

export interface BookingEditor {
  date: string;
  selection: Selection;
  fields: BookingFields;
}

export function selectTime(previous: BookingEditor | null, date: string, selection: Selection | null): BookingEditor | null {
  if (!selection) return null;
  const sameRoom = previous?.date === date && previous.selection.roomId === selection.roomId;
  const fields = sameRoom ? previous.fields : {
    purpose: previous?.fields.purpose ?? "",
    useType: previous?.fields.useType ?? "",
    invite: previous?.fields.invite ?? false,
    bookingUsage: "",
    courseCode: "",
    people: [],
  };
  return { date, selection, fields };
}
