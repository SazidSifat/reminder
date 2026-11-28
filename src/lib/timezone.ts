import { DateTime } from "luxon";

export const DEFAULT_TIMEZONE = "Asia/Dhaka";

export function nowInTimezone(timezone: string = DEFAULT_TIMEZONE, referenceUtc: Date = new Date()): DateTime {
  const dt = DateTime.fromJSDate(referenceUtc, { zone: "utc" }).setZone(timezone);
  if (!dt.isValid) {
    return DateTime.fromJSDate(referenceUtc, { zone: "utc" }).setZone(DEFAULT_TIMEZONE);
  }
  return dt;
}

export function formatGregorianDate(dt: DateTime): string {
  return dt.toFormat("yyyy-MM-dd");
}

export function formatTimeHHmm(dt: DateTime): string {
  return dt.toFormat("HH:mm");
}

export function parseLocalDateAndTimeToUtc(
  gregorianDate: string,
  timeHHmm: string,
  timezone: string = DEFAULT_TIMEZONE
): Date {
  const [hourStr = "06", minStr = "00"] = timeHHmm.split(":");
  const dt = DateTime.fromISO(gregorianDate, { zone: timezone }).set({
    hour: Number(hourStr),
    minute: Number(minStr),
    second: 0,
    millisecond: 0,
  });
  return dt.toUTC().toJSDate();
}

export function getStartOfDayUtc(gregorianDate: string, timezone: string = DEFAULT_TIMEZONE): Date {
  return DateTime.fromISO(gregorianDate, { zone: timezone }).startOf("day").toUTC().toJSDate();
}

export function getEndOfDayUtc(gregorianDate: string, timezone: string = DEFAULT_TIMEZONE): Date {
  return DateTime.fromISO(gregorianDate, { zone: timezone }).endOf("day").toUTC().toJSDate();
}

export function addDaysToGregorian(gregorianDate: string, days: number): string {
  return DateTime.fromISO(gregorianDate, { zone: "utc" }).plus({ days }).toFormat("yyyy-MM-dd");
}

export function getWeekdayIndex(gregorianDate: string, timezone: string = DEFAULT_TIMEZONE): number {
  // Returns 0 = Sunday .. 6 = Saturday (JS Date style, 5 = Friday)
  const dt = DateTime.fromISO(gregorianDate, { zone: timezone });
  // luxon weekday: 1=Monday .. 7=Sunday
  return dt.weekday === 7 ? 0 : dt.weekday;
}

export function isValidTimezone(tz: string): boolean {
  return DateTime.local().setZone(tz).isValid;
}

export function formatReadableGregorian(gregorianDate: string, timezone: string = DEFAULT_TIMEZONE): string {
  const dt = DateTime.fromISO(gregorianDate, { zone: timezone });
  return dt.isValid ? dt.toFormat("cccc, d LLLL yyyy") : gregorianDate;
}
