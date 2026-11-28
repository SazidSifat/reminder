import { prisma } from "@/lib/prisma";
import { logger } from "@/lib/logger";
import {
  AlAdhanDayRecord,
  HIJRI_MONTH_NAMES,
  fallbackHijriCalculation,
  fetchAlAdhanGregorianMonth,
} from "@/services/islamic-calendar/aladhan-client";
import { DateTime } from "luxon";

export interface ResolvedCalendarDay {
  gregorianDate: string;
  gregorianDay: number;
  gregorianMonth: number;
  gregorianYear: number;
  weekday: string;
  hijriDate: string;
  hijriDay: number;
  hijriMonth: number;
  hijriMonthNameEn: string;
  hijriMonthNameAr: string;
  hijriYear: number;
  hijriDaysInMonth: number;
  isCalculated: boolean;
  isOverridden: boolean;
  isObserved: boolean;
  overrideNote: string | null;
}

export async function syncGregorianMonth(
  year: number,
  month: number,
  options: { fetchImpl?: typeof fetch } = {}
): Promise<{ syncedCount: number; source: "aladhan" | "fallback"; error?: string }> {
  const settings = await prisma.appSettings.findUnique({ where: { id: "default" } });
  const method = settings?.hijriCalculationMethod ?? 1;
  const adjustment = settings?.hijriAdjustment ?? 0;

  let records: AlAdhanDayRecord[] = [];
  let source: "aladhan" | "fallback" = "aladhan";
  let syncError: string | undefined;

  try {
    records = await fetchAlAdhanGregorianMonth(year, month, {
      method,
      adjustment,
      fetchImpl: options.fetchImpl,
    });
  } catch (err) {
    source = "fallback";
    syncError = err instanceof Error ? err.message : "Failed to fetch AlAdhan calendar";
    logger.warn("AlAdhan calendar fetch failed; preserving cache and using fallback where missing", {
      year,
      month,
      error: syncError,
    });

    const daysInMonth = DateTime.utc(year, month, 1).daysInMonth ?? 30;
    for (let day = 1; day <= daysInMonth; day++) {
      const gDate = `${String(year).padStart(4, "0")}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
      records.push(fallbackHijriCalculation(gDate, adjustment));
    }
  }

  for (const record of records) {
    if (source === "aladhan") {
      await prisma.calendarDay.upsert({
        where: { gregorianDate: record.gregorianDate },
        update: {
          gregorianDay: record.gregorianDay,
          gregorianMonth: record.gregorianMonth,
          gregorianYear: record.gregorianYear,
          weekday: record.weekday,
          hijriDate: record.hijriDate,
          hijriDay: record.hijriDay,
          hijriMonth: record.hijriMonth,
          hijriMonthNameEn: record.hijriMonthNameEn,
          hijriMonthNameAr: record.hijriMonthNameAr,
          hijriYear: record.hijriYear,
          hijriDaysInMonth: record.hijriDaysInMonth,
          isCalculated: true,
          calculationMethod: method,
          adjustment,
          rawPayload: record.rawPayload as object,
          syncedAt: new Date(),
        },
        create: {
          gregorianDate: record.gregorianDate,
          gregorianDay: record.gregorianDay,
          gregorianMonth: record.gregorianMonth,
          gregorianYear: record.gregorianYear,
          weekday: record.weekday,
          hijriDate: record.hijriDate,
          hijriDay: record.hijriDay,
          hijriMonth: record.hijriMonth,
          hijriMonthNameEn: record.hijriMonthNameEn,
          hijriMonthNameAr: record.hijriMonthNameAr,
          hijriYear: record.hijriYear,
          hijriDaysInMonth: record.hijriDaysInMonth,
          isCalculated: true,
          calculationMethod: method,
          adjustment,
          rawPayload: record.rawPayload as object,
        },
      });
    } else {
      // Only fill missing days on fallback; never overwrite previously synced AlAdhan cache
      const existing = await prisma.calendarDay.findUnique({
        where: { gregorianDate: record.gregorianDate },
      });
      if (!existing) {
        await prisma.calendarDay.create({
          data: {
            gregorianDate: record.gregorianDate,
            gregorianDay: record.gregorianDay,
            gregorianMonth: record.gregorianMonth,
            gregorianYear: record.gregorianYear,
            weekday: record.weekday,
            hijriDate: record.hijriDate,
            hijriDay: record.hijriDay,
            hijriMonth: record.hijriMonth,
            hijriMonthNameEn: record.hijriMonthNameEn,
            hijriMonthNameAr: record.hijriMonthNameAr,
            hijriYear: record.hijriYear,
            hijriDaysInMonth: record.hijriDaysInMonth,
            isCalculated: true,
            calculationMethod: method,
            adjustment,
            rawPayload: record.rawPayload as object,
          },
        });
      }
    }
  }

  // Note: CalendarOverride rows are stored in a separate table and NEVER modified by sync.
  await prisma.appSettings.upsert({
    where: { id: "default" },
    update: {
      lastCalendarSyncAt: source === "aladhan" ? new Date() : settings?.lastCalendarSyncAt ?? null,
      lastCalendarSyncStatus: source === "aladhan" ? "SUCCESS" : "DEGRADED",
      lastCalendarSyncError: syncError ?? null,
    },
    create: {
      id: "default",
      lastCalendarSyncAt: source === "aladhan" ? new Date() : null,
      lastCalendarSyncStatus: source === "aladhan" ? "SUCCESS" : "DEGRADED",
      lastCalendarSyncError: syncError ?? null,
    },
  });

  return { syncedCount: records.length, source, error: syncError };
}

export function mergeDayWithOverride(
  day: {
    gregorianDate: string;
    gregorianDay: number;
    gregorianMonth: number;
    gregorianYear: number;
    weekday: string;
    hijriDate: string;
    hijriDay: number;
    hijriMonth: number;
    hijriMonthNameEn: string;
    hijriMonthNameAr: string;
    hijriYear: number;
    hijriDaysInMonth: number;
    isCalculated: boolean;
  },
  override?: {
    hijriDay: number;
    hijriMonth: number;
    hijriYear: number;
    hijriMonthNameEn: string;
    note: string | null;
    isObserved: boolean;
  } | null
): ResolvedCalendarDay {
  if (!override) {
    return {
      ...day,
      isOverridden: false,
      isObserved: false,
      overrideNote: null,
    };
  }

  const monthMeta = HIJRI_MONTH_NAMES[override.hijriMonth];
  return {
    ...day,
    hijriDay: override.hijriDay,
    hijriMonth: override.hijriMonth,
    hijriYear: override.hijriYear,
    hijriMonthNameEn: override.hijriMonthNameEn || monthMeta?.en || day.hijriMonthNameEn,
    hijriMonthNameAr: monthMeta?.ar || day.hijriMonthNameAr,
    hijriDate: `${String(override.hijriDay).padStart(2, "0")}-${String(override.hijriMonth).padStart(2, "0")}-${override.hijriYear}`,
    isCalculated: !override.isObserved,
    isOverridden: true,
    isObserved: override.isObserved,
    overrideNote: override.note,
  };
}

export async function getMonthCalendarDays(year: number, month: number): Promise<ResolvedCalendarDay[]> {
  let cachedDays = await prisma.calendarDay.findMany({
    where: { gregorianYear: year, gregorianMonth: month },
    orderBy: { gregorianDay: "asc" },
  });

  const expectedDays = DateTime.utc(year, month, 1).daysInMonth ?? 30;
  if (cachedDays.length < expectedDays) {
    await syncGregorianMonth(year, month);
    cachedDays = await prisma.calendarDay.findMany({
      where: { gregorianYear: year, gregorianMonth: month },
      orderBy: { gregorianDay: "asc" },
    });
  }

  const gregorianDates = cachedDays.map((d) => d.gregorianDate);
  const overrides = await prisma.calendarOverride.findMany({
    where: { gregorianDate: { in: gregorianDates } },
  });
  const overrideMap = new Map(overrides.map((o) => [o.gregorianDate, o]));

  return cachedDays.map((day) => mergeDayWithOverride(day, overrideMap.get(day.gregorianDate)));
}

export async function resolveCalendarDay(gregorianDate: string): Promise<ResolvedCalendarDay> {
  const [yStr = "2026", mStr = "1"] = gregorianDate.split("-");
  const year = Number(yStr);
  const month = Number(mStr);

  let day = await prisma.calendarDay.findUnique({ where: { gregorianDate } });
  if (!day) {
    await syncGregorianMonth(year, month);
    day = await prisma.calendarDay.findUnique({ where: { gregorianDate } });
  }

  const baseDay =
    day ??
    (() => {
      const fb = fallbackHijriCalculation(gregorianDate, 0);
      return {
        ...fb,
        isCalculated: true,
      };
    })();

  const override = await prisma.calendarOverride.findUnique({ where: { gregorianDate } });
  return mergeDayWithOverride(baseDay, override);
}

export async function upsertCalendarOverride(input: {
  gregorianDate: string;
  hijriDay: number;
  hijriMonth: number;
  hijriYear: number;
  hijriMonthNameEn?: string;
  note?: string | null;
  isObserved?: boolean;
}) {
  const monthName =
    input.hijriMonthNameEn?.trim() || HIJRI_MONTH_NAMES[input.hijriMonth]?.en || `Month ${input.hijriMonth}`;

  return prisma.calendarOverride.upsert({
    where: { gregorianDate: input.gregorianDate },
    update: {
      hijriDay: input.hijriDay,
      hijriMonth: input.hijriMonth,
      hijriYear: input.hijriYear,
      hijriMonthNameEn: monthName,
      note: input.note ?? null,
      isObserved: input.isObserved ?? true,
    },
    create: {
      gregorianDate: input.gregorianDate,
      hijriDay: input.hijriDay,
      hijriMonth: input.hijriMonth,
      hijriYear: input.hijriYear,
      hijriMonthNameEn: monthName,
      note: input.note ?? null,
      isObserved: input.isObserved ?? true,
    },
  });
}

export async function deleteCalendarOverride(gregorianDate: string) {
  return prisma.calendarOverride.deleteMany({
    where: { gregorianDate },
  });
}
