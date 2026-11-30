import { feeText } from "../../lib/account";
import type { MyBooking, SessionInfo } from "../../lib/api";

const utc = (date: string, time: string) =>
  new Date(`${date}T${time}:00+08:00`).toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");

const escape = (s: string) => s.replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\r?\n/g, "\\n");

/** Downloads one booking as an .ics file. Times are stored in UTC so any calendar shows Singapore wall time correctly. */
export function downloadIcs(b: MyBooking, account?: Pick<SessionInfo, "userType" | "credits">) {
  const description = [
    `Purpose: ${b.purpose}`,
    b.use_type && `Use type: ${b.use_type}`,
    b.reference && `Reference: ${b.reference}`,
    b.co_bookers.length > 0 && `Co-bookers: ${b.co_bookers.join(", ")}`,
    b.fee && `Fee: ${feeText(b.fee, account, "e-credits")}`,
  ]
    .filter(Boolean)
    .join("\n");
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//FBS Remix//My bookings//EN",
    "CALSCALE:GREGORIAN",
    "BEGIN:VEVENT",
    `UID:${b.booking_id || b.reference}@fbs-booking`,
    `DTSTAMP:${new Date().toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "")}`,
    `DTSTART:${utc(b.date, b.start)}`,
    `DTEND:${utc(b.date, b.end)}`,
    `SUMMARY:${escape(`${b.facility} — ${b.purpose || "FBS booking"}`)}`,
    `LOCATION:${escape(b.facility)}`,
    `DESCRIPTION:${escape(description)}`,
    "END:VEVENT",
    "END:VCALENDAR",
  ];
  const file = new Blob([lines.join("\r\n") + "\r\n"], { type: "text/calendar;charset=utf-8" });
  const url = URL.createObjectURL(file);
  const a = document.createElement("a");
  a.href = url;
  a.download = `${(b.reference || b.facility).replace(/[^\w.-]+/g, "_")}.ics`;
  a.click();
  URL.revokeObjectURL(url);
}
