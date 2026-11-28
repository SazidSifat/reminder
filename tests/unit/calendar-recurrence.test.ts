import { describe, expect, it } from "vitest";
import { CalendarType, RecurrenceType } from "@prisma/client";
import { doesEventMatchDay, RecurrenceEventInput } from "@/modules/events/recurrence";
import { ResolvedCalendarDay } from "@/modules/calendar/service";
import {
  formatGregorianDate,
  formatTimeHHmm,
  nowInTimezone,
  parseLocalDateAndTimeToUtc,
} from "@/lib/timezone";

function makeDay(overrides: Partial<ResolvedCalendarDay> = {}): ResolvedCalendarDay {
  return {
    gregorianDate: "2026-03-20",
    gregorianDay: 20,
    gregorianMonth: 3,
    gregorianYear: 2026,
    weekday: "Friday",
    hijriDate: "01-10-1447",
    hijriDay: 1,
    hijriMonth: 10,
    hijriMonthNameEn: "Shawwal",
    hijriMonthNameAr: "شَوَّال",
    hijriYear: 1447,
    hijriDaysInMonth: 29,
    isCalculated: true,
    isOverridden: false,
    isObserved: false,
    overrideNote: null,
    ...overrides,
  };
}

function makeEvent(overrides: Partial<RecurrenceEventInput> = {}): RecurrenceEventInput {
  return {
    id: "ev-1",
    enabled: true,
    calendarType: CalendarType.GREGORIAN,
    recurrenceType: RecurrenceType.ONE_TIME_GREGORIAN,
    startDate: "2026-03-20",
    endDate: null,
    hijriMonth: null,
    hijriDay: null,
    hijriEndMonth: null,
    hijriEndDay: null,
    observedDayOffset: 0,
    recurrenceDayOfWeek: null,
    offsetDays: 0,
    ...overrides,
  };
}

describe("Gregorian & Hijri recurrence", () => {
  it("matches ONE_TIME_GREGORIAN and supports before/after offsetDays", async () => {
    const day = makeDay({ gregorianDate: "2026-03-19" });
    const resolveMap = new Map<string, ResolvedCalendarDay>([
      ["2026-03-19", makeDay({ gregorianDate: "2026-03-19", gregorianDay: 19 })],
      ["2026-03-20", makeDay({ gregorianDate: "2026-03-20", gregorianDay: 20 })],
    ]);
    const resolver = async (g: string) => resolveMap.get(g) ?? makeDay({ gregorianDate: g });

    // Event on 2026-03-20 with offsetDays = -1 fires on 2026-03-19
    const ev = makeEvent({ startDate: "2026-03-20", offsetDays: -1 });
    expect(await doesEventMatchDay(ev, day, resolver, "Asia/Dhaka")).toBe(true);
    expect(await doesEventMatchDay(ev, resolveMap.get("2026-03-20")!, resolver, "Asia/Dhaka")).toBe(
      false
    );
  });

  it("matches WEEKLY Friday Jumu'ah recurrence", async () => {
    const friday = makeDay({ gregorianDate: "2026-11-27" }); // Friday
    const saturday = makeDay({ gregorianDate: "2026-11-28" }); // Saturday
    const ev = makeEvent({
      recurrenceType: RecurrenceType.WEEKLY,
      startDate: null,
      recurrenceDayOfWeek: 5,
    });
    const resolver = async (g: string) => makeDay({ gregorianDate: g });

    expect(await doesEventMatchDay(ev, friday, resolver, "Asia/Dhaka")).toBe(true);
    expect(await doesEventMatchDay(ev, saturday, resolver, "Asia/Dhaka")).toBe(false);
  });

  it("matches MONTHLY_GREGORIAN and ANNUAL_GREGORIAN", async () => {
    const day = makeDay({ gregorianDate: "2026-05-15", gregorianMonth: 5, gregorianDay: 15 });
    const resolver = async (g: string) => makeDay({ gregorianDate: g });

    const monthly = makeEvent({
      recurrenceType: RecurrenceType.MONTHLY_GREGORIAN,
      startDate: "2025-01-15",
    });
    const annual = makeEvent({
      recurrenceType: RecurrenceType.ANNUAL_GREGORIAN,
      startDate: "2024-05-15",
    });

    expect(await doesEventMatchDay(monthly, day, resolver, "Asia/Dhaka")).toBe(true);
    expect(await doesEventMatchDay(annual, day, resolver, "Asia/Dhaka")).toBe(true);
  });

  it("matches ANNUAL_HIJRI and handles 29-day vs 30-day Ramadan lengths", async () => {
    const resolver = async (g: string) => makeDay({ gregorianDate: g });
    const lastTenNights = makeEvent({
      calendarType: CalendarType.HIJRI,
      recurrenceType: RecurrenceType.HIJRI_RANGE,
      startDate: null,
      hijriMonth: 9,
      hijriDay: 21,
      hijriEndMonth: 9,
      hijriEndDay: 30,
    });

    // 29-day Ramadan: 29th matches, 1st Shawwal does not
    const ramadan29 = makeDay({ hijriMonth: 9, hijriDay: 29, hijriDaysInMonth: 29 });
    const shawwal1 = makeDay({ hijriMonth: 10, hijriDay: 1, hijriDaysInMonth: 30 });
    expect(await doesEventMatchDay(lastTenNights, ramadan29, resolver, "Asia/Dhaka")).toBe(true);
    expect(await doesEventMatchDay(lastTenNights, shawwal1, resolver, "Asia/Dhaka")).toBe(false);

    // 30-day Ramadan: 30th matches as well
    const ramadan30 = makeDay({ hijriMonth: 9, hijriDay: 30, hijriDaysInMonth: 30 });
    expect(await doesEventMatchDay(lastTenNights, ramadan30, resolver, "Asia/Dhaka")).toBe(true);

    // Annual Hijri event configured for day 30 clamps cleanly when month has 29 days
    const endOfMonthEvent = makeEvent({
      calendarType: CalendarType.HIJRI,
      recurrenceType: RecurrenceType.ANNUAL_HIJRI,
      startDate: null,
      hijriMonth: 9,
      hijriDay: 30,
    });
    expect(await doesEventMatchDay(endOfMonthEvent, ramadan29, resolver, "Asia/Dhaka")).toBe(true);
  });

  it("evaluates Asia/Dhaka timezone offsets accurately across UTC midnight", () => {
    // 2026-11-28T20:30:00Z is already 2026-11-29 02:30 in Asia/Dhaka (+06:00)
    const utcDate = new Date("2026-11-28T20:30:00Z");
    const dhaka = nowInTimezone("Asia/Dhaka", utcDate);
    expect(formatGregorianDate(dhaka)).toBe("2026-11-29");
    expect(formatTimeHHmm(dhaka)).toBe("02:30");

    const backToUtc = parseLocalDateAndTimeToUtc("2026-11-29", "06:00", "Asia/Dhaka");
    expect(backToUtc.toISOString()).toBe("2026-11-29T00:00:00.000Z");
  });
});
