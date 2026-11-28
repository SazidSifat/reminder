import { CalendarType, RecurrenceType } from "@prisma/client";
import { addDaysToGregorian, getWeekdayIndex } from "@/lib/timezone";
import { ResolvedCalendarDay } from "@/modules/calendar/service";

export interface RecurrenceEventInput {
  id: string;
  enabled: boolean;
  calendarType: CalendarType;
  recurrenceType: RecurrenceType;
  startDate: string | null;
  endDate: string | null;
  hijriMonth: number | null;
  hijriDay: number | null;
  hijriEndMonth: number | null;
  hijriEndDay: number | null;
  observedDayOffset: number;
  recurrenceDayOfWeek: number | null;
  offsetDays: number;
}

function compareMonthDay(m1: number, d1: number, m2: number, d2: number): number {
  if (m1 !== m2) return m1 - m2;
  return d1 - d2;
}

function isWithinHijriRange(
  hijriMonth: number,
  hijriDay: number,
  startMonth: number,
  startDay: number,
  endMonth: number,
  endDay: number
): boolean {
  // Handle single-year range and wrap-around (e.g. Dhul Hijjah -> Muharram)
  if (compareMonthDay(startMonth, startDay, endMonth, endDay) <= 0) {
    return (
      compareMonthDay(hijriMonth, hijriDay, startMonth, startDay) >= 0 &&
      compareMonthDay(hijriMonth, hijriDay, endMonth, endDay) <= 0
    );
  }
  return (
    compareMonthDay(hijriMonth, hijriDay, startMonth, startDay) >= 0 ||
    compareMonthDay(hijriMonth, hijriDay, endMonth, endDay) <= 0
  );
}

/**
 * Evaluates whether an event triggers on a given target date.
 * Supports `offsetDays` (-N before event, 0 on event, +N after event)
 * and `observedDayOffset` (built-in event date shift).
 * When `offsetDays` != 0, we evaluate the base event against (targetGregorianDate - offsetDays).
 */
export async function doesEventMatchDay(
  event: RecurrenceEventInput,
  targetDay: ResolvedCalendarDay,
  resolveDayFn: (gregorianDate: string) => Promise<ResolvedCalendarDay>,
  timezone: string
): Promise<boolean> {
  if (!event.enabled) return false;

  const totalShift = event.offsetDays + event.observedDayOffset;
  const baseGregorianDate =
    totalShift === 0 ? targetDay.gregorianDate : addDaysToGregorian(targetDay.gregorianDate, -totalShift);

  const baseDay =
    baseGregorianDate === targetDay.gregorianDate ? targetDay : await resolveDayFn(baseGregorianDate);

  // Check optional active Gregorian bounds for daily/weekly/monthly/annual events
  if (
    event.recurrenceType !== RecurrenceType.ONE_TIME_GREGORIAN &&
    event.startDate &&
    baseDay.gregorianDate < event.startDate
  ) {
    return false;
  }
  if (event.endDate && baseDay.gregorianDate > event.endDate) {
    return false;
  }

  switch (event.recurrenceType) {
    case RecurrenceType.ONE_TIME_GREGORIAN: {
      return event.startDate === baseDay.gregorianDate;
    }

    case RecurrenceType.DAILY: {
      return true;
    }

    case RecurrenceType.WEEKLY: {
      if (event.recurrenceDayOfWeek === null || event.recurrenceDayOfWeek === undefined) {
        return false;
      }
      const weekday = getWeekdayIndex(baseDay.gregorianDate, timezone);
      return weekday === event.recurrenceDayOfWeek;
    }

    case RecurrenceType.MONTHLY_GREGORIAN: {
      if (!event.startDate) return false;
      const [, , startDayStr] = event.startDate.split("-");
      const targetDayOfMonth = Number(startDayStr);
      return baseDay.gregorianDay === targetDayOfMonth;
    }

    case RecurrenceType.ANNUAL_GREGORIAN: {
      if (!event.startDate) return false;
      const [, startMonthStr, startDayStr] = event.startDate.split("-");
      return (
        baseDay.gregorianMonth === Number(startMonthStr) &&
        baseDay.gregorianDay === Number(startDayStr)
      );
    }

    case RecurrenceType.ANNUAL_HIJRI: {
      if (!event.hijriMonth || !event.hijriDay) return false;
      // Variable Hijri month length handling:
      // If event is configured for day 30 of a Hijri month that only has 29 days this year,
      // clamp to day 29 (last day of month) so end-of-month events still fire cleanly if needed.
      const effectiveDay =
        event.hijriDay > baseDay.hijriDaysInMonth ? baseDay.hijriDaysInMonth : event.hijriDay;
      return baseDay.hijriMonth === event.hijriMonth && baseDay.hijriDay === effectiveDay;
    }

    case RecurrenceType.HIJRI_RANGE: {
      if (!event.hijriMonth || !event.hijriDay) return false;
      const endMonth = event.hijriEndMonth ?? event.hijriMonth;
      const rawEndDay = event.hijriEndDay ?? event.hijriDay;
      // Variable Hijri month length handling (e.g., Ramadan 21..30 works cleanly in 29-day Ramadan too)
      const effectiveEndDay =
        endMonth === baseDay.hijriMonth && rawEndDay > baseDay.hijriDaysInMonth
          ? baseDay.hijriDaysInMonth
          : rawEndDay;
      return isWithinHijriRange(
        baseDay.hijriMonth,
        baseDay.hijriDay,
        event.hijriMonth,
        event.hijriDay,
        endMonth,
        effectiveEndDay
      );
    }

    default:
      return false;
  }
}
