import { DateTime } from "luxon";

export function minutesToTime(minutes: number) {
  const hours = Math.floor(minutes / 60);
  const mins = minutes % 60;
  return `${String(hours).padStart(2, "0")}:${String(mins).padStart(2, "0")}`;
}

export function minutesToTime12(minutes: number) {
  const hours24 = Math.floor(minutes / 60);
  const mins = minutes % 60;
  const meridiem = hours24 >= 12 ? "PM" : "AM";
  const hours12 = hours24 % 12 === 0 ? 12 : hours24 % 12;
  return `${hours12}:${String(mins).padStart(2, "0")} ${meridiem}`;
}

export function timeToMinutes(value: string) {
  const match = /^(\d{2}):(\d{2})$/.exec(value);
  if (!match) throw new Error("Expected HH:MM time");
  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  if (hours > 23 || minutes > 59) throw new Error("Invalid time");
  return hours * 60 + minutes;
}

export function localDateMinutesToUtc(dateIso: string, minutes: number, timezone: string) {
  const dt = DateTime.fromISO(dateIso, { zone: timezone }).startOf("day").plus({ minutes });
  if (!dt.isValid) throw new Error(`Invalid date/time for ${timezone}: ${dt.invalidExplanation}`);
  return dt.toUTC().toJSDate();
}

export function utcToClub(date: Date | string, timezone: string) {
  const dt = DateTime.fromJSDate(date instanceof Date ? date : new Date(date), { zone: "utc" }).setZone(timezone);
  return {
    date: dt.toISODate()!,
    weekday: dt.weekday,
    minutes: dt.hour * 60 + dt.minute,
    time: dt.toFormat("HH:mm"),
    time12: dt.toFormat("h:mm a"),
    display: dt.toFormat("ccc, LLL d yyyy h:mm a"),
    dateDisplay: dt.toFormat("ccc, LLL d yyyy")
  };
}

export function clubNow(timezone: string) {
  return DateTime.now().setZone(timezone);
}

export function isoDateToday(timezone: string) {
  return clubNow(timezone).toISODate()!;
}

export function addMinutes(date: Date, minutes: number) {
  return new Date(date.getTime() + minutes * 60_000);
}

export function formatDateInput(date: Date | string, timezone: string) {
  return utcToClub(date, timezone).date;
}

export function formatTimeInput(date: Date | string, timezone: string) {
  return utcToClub(date, timezone).time;
}

export function assertValidTimezone(timezone: string) {
  const dt = DateTime.now().setZone(timezone);
  if (!dt.isValid) throw new Error("Invalid IANA timezone");
}
