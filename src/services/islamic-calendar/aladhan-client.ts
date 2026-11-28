import { z } from "zod";

export const HIJRI_MONTH_NAMES: Record<number, { en: string; ar: string }> = {
  1: { en: "Muharram", ar: "مُحَرَّم" },
  2: { en: "Safar", ar: "صَفَر" },
  3: { en: "Rabi al-Awwal", ar: "رَبِيع الأَوَّل" },
  4: { en: "Rabi al-Thani", ar: "رَبِيع الثَّانِي" },
  5: { en: "Jumada al-Ula", ar: "جُمَادَى الأُولَى" },
  6: { en: "Jumada al-Akhirah", ar: "جُمَادَى الآخِرَة" },
  7: { en: "Rajab", ar: "رَجَب" },
  8: { en: "Sha'ban", ar: "شَعْبَان" },
  9: { en: "Ramadan", ar: "رَمَضَان" },
  10: { en: "Shawwal", ar: "شَوَّال" },
  11: { en: "Dhul Qi'dah", ar: "ذُو القَعْدَة" },
  12: { en: "Dhul Hijjah", ar: "ذُو الحِجَّة" },
};

const aladhanDaySchema = z.object({
  gregorian: z.object({
    date: z.string(), // DD-MM-YYYY
    day: z.string(),
    month: z.object({ number: z.number(), en: z.string() }),
    year: z.string(),
    weekday: z.object({ en: z.string() }),
  }),
  hijri: z.object({
    date: z.string(), // DD-MM-YYYY
    day: z.string(),
    month: z.object({
      number: z.number(),
      en: z.string(),
      ar: z.string(),
      days: z.number().optional(),
    }),
    year: z.string(),
  }),
});

const aladhanCalendarResponseSchema = z.object({
  code: z.number(),
  status: z.string(),
  data: z.array(aladhanDaySchema),
});

export interface AlAdhanDayRecord {
  gregorianDate: string; // YYYY-MM-DD
  gregorianDay: number;
  gregorianMonth: number;
  gregorianYear: number;
  weekday: string;
  hijriDate: string; // DD-MM-YYYY
  hijriDay: number;
  hijriMonth: number;
  hijriMonthNameEn: string;
  hijriMonthNameAr: string;
  hijriYear: number;
  hijriDaysInMonth: number;
  rawPayload: unknown;
}

export async function fetchAlAdhanGregorianMonth(
  year: number,
  month: number,
  options: { method?: number; adjustment?: number; fetchImpl?: typeof fetch } = {}
): Promise<AlAdhanDayRecord[]> {
  const method = options.method ?? 1;
  const adjustment = options.adjustment ?? 0;
  const fetchFn = options.fetchImpl ?? fetch;

  const url = new URL(`https://api.aladhan.com/v1/gToHCalendar/${month}/${year}`);
  if (adjustment !== 0) {
    url.searchParams.set("adjustment", String(adjustment));
  }
  url.searchParams.set("calendarMethod", method === 1 ? "HJCoSA" : "UAQ");

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 10000);

  try {
    const res = await fetchFn(url.toString(), {
      signal: controller.signal,
      headers: { Accept: "application/json" },
      cache: "no-store",
    });

    if (!res.ok) {
      throw new Error(`AlAdhan API returned HTTP ${res.status}`);
    }

    const json = await res.json();
    const parsed = aladhanCalendarResponseSchema.parse(json);

    return parsed.data.map((entry) => {
      const gDay = Number(entry.gregorian.day);
      const gMonth = entry.gregorian.month.number;
      const gYear = Number(entry.gregorian.year);
      const gregorianDate = `${String(gYear).padStart(4, "0")}-${String(gMonth).padStart(2, "0")}-${String(gDay).padStart(2, "0")}`;

      const hMonth = entry.hijri.month.number;
      const fallbackMeta = HIJRI_MONTH_NAMES[hMonth];

      return {
        gregorianDate,
        gregorianDay: gDay,
        gregorianMonth: gMonth,
        gregorianYear: gYear,
        weekday: entry.gregorian.weekday.en,
        hijriDate: entry.hijri.date,
        hijriDay: Number(entry.hijri.day),
        hijriMonth: hMonth,
        hijriMonthNameEn: entry.hijri.month.en || fallbackMeta?.en || `Month ${hMonth}`,
        hijriMonthNameAr: entry.hijri.month.ar || fallbackMeta?.ar || "",
        hijriYear: Number(entry.hijri.year),
        hijriDaysInMonth: entry.hijri.month.days ?? 30,
        rawPayload: entry,
      };
    });
  } finally {
    clearTimeout(timer);
  }
}

export function fallbackHijriCalculation(gregorianDate: string, adjustment = 0): AlAdhanDayRecord {
  const [yStr = "2026", mStr = "1", dStr = "1"] = gregorianDate.split("-");
  const baseDate = new Date(Date.UTC(Number(yStr), Number(mStr) - 1, Number(dStr)));
  const adjustedDate = new Date(baseDate.getTime() + adjustment * 86400000);

  const parts = new Intl.DateTimeFormat("en-u-ca-islamic-umalqura", {
    day: "numeric",
    month: "numeric",
    year: "numeric",
    timeZone: "UTC",
  }).formatToParts(adjustedDate);

  const hDay = Number(parts.find((p) => p.type === "day")?.value ?? "1");
  const hMonth = Number(parts.find((p) => p.type === "month")?.value ?? "1");
  const hYearRaw = parts.find((p) => p.type === "year")?.value ?? "1448";
  const hYear = Number(hYearRaw.replace(/\D/g, "")) || 1448;

  const weekday = new Intl.DateTimeFormat("en-US", {
    weekday: "long",
    timeZone: "UTC",
  }).format(baseDate);

  const monthMeta = HIJRI_MONTH_NAMES[hMonth] ?? { en: `Month ${hMonth}`, ar: "" };

  return {
    gregorianDate,
    gregorianDay: Number(dStr),
    gregorianMonth: Number(mStr),
    gregorianYear: Number(yStr),
    weekday,
    hijriDate: `${String(hDay).padStart(2, "0")}-${String(hMonth).padStart(2, "0")}-${hYear}`,
    hijriDay: hDay,
    hijriMonth: hMonth,
    hijriMonthNameEn: monthMeta.en,
    hijriMonthNameAr: monthMeta.ar,
    hijriYear: hYear,
    hijriDaysInMonth: 30,
    rawPayload: { source: "intl-fallback" },
  };
}
