import { AudioAsset, ContentStatus, ContentType } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { formatGregorianDate, formatReadableGregorian, nowInTimezone } from "@/lib/timezone";
import { ResolvedCalendarDay, resolveCalendarDay } from "@/modules/calendar/service";
import { getEventsMatchingDay } from "@/modules/events/service";
import { MatchableContent } from "@/modules/matching/service";
import { generatePerspectiveWithAi, findBestAudioWithAi } from "@/services/ai/client";
import { fetchAyatAudioFromApi, fetchSurahAudioFromApi } from "@/services/audio-providers/client";

export interface DailyPerspective {
  gregorianDate: string;
  hijriDateLabel: string;
  weekday: string;
  theme: string;
  philosophy: string;
  wishesMessage: string;
  recommendedTags: string[];
  activeEvents: string[];
}

const DAILY_ROTATION: Array<{
  theme: string;
  philosophy: string;
  tags: string[];
  wishEn: string;
  wishBn: string;
}> = [
  {
    theme: "Gratitude & Remembrance (Shukr & Dhikr)",
    philosophy: "Begin the day by recognizing Allah's countless blessings and anchoring the heart in dhikr.",
    tags: ["gratitude", "morning", "hope"],
    wishEn: "May Allah fill your day with gratitude, serenity, and barakah.",
    wishBn: "আল্লাহ আপনার আজকের দিনটি কৃতজ্ঞতা, প্রশান্তি এবং বরকতে ভরে দিন।",
  },
  {
    theme: "Patience & Trust in Allah (Sabr & Tawakkul)",
    philosophy: "Every test carries hidden mercy; steadfastness and reliance on Allah bring ease after hardship.",
    tags: ["patience", "tawakkul", "hope"],
    wishEn: "May Allah grant you patience in every trial and ease in every endeavor today.",
    wishBn: "আল্লাহ আপনাকে প্রতিটি কাজে ধৈর্য, তাওয়াক্কুল এবং সহজতা দান করুন।",
  },
  {
    theme: "Mercy & Seeking Forgiveness (Rahmah & Istighfar)",
    philosophy: "Turning back to Allah with sincere istighfar refreshes the soul and opens doors of mercy.",
    tags: ["forgiveness", "hope", "evening"],
    wishEn: "May Allah shower His forgiveness and mercy upon you and your family today.",
    wishBn: "আল্লাহ আজ আপনাকে ও আপনার পরিবারকে তাঁর ক্ষমা ও রহমতে আবৃত রাখুন।",
  },
  {
    theme: "Devotion, Prayer & Generosity (Salah & Sadaqah)",
    philosophy: "Mindful prayer elevates the heart while quiet kindness to others purifies wealth and spirit.",
    tags: ["salah", "charity", "gratitude"],
    wishEn: "May your prayers bring light to your heart and your kindness bring joy to others today.",
    wishBn: "আজকের সালাত আপনার হৃদয়ে নূর আনুক এবং আপনার দান ও সদাচরণ মানুষের কল্যাণ বয়ে আনুক।",
  },
];

export function resolveDailyPerspective(
  day: ResolvedCalendarDay,
  activeEvents: Array<{ name: string; topicTags: string[] }>,
  language = "both"
): DailyPerspective {
  const hijriLabel = `${day.hijriDay} ${day.hijriMonthNameEn} ${day.hijriYear} AH`;
  const eventNames = activeEvents.map((e) => e.name);
  const eventTags = activeEvents.flatMap((e) => e.topicTags.map((t) => t.toLowerCase()));

  let theme: string;
  let philosophy: string;
  let wishEn: string;
  let wishBn: string;
  let baseTags: string[];

  if (day.hijriMonth === 9 && day.hijriDay >= 21) {
    theme = "Last Ten Nights of Ramadan — Seeking Laylatul Qadr";
    philosophy = "These blessed nights invite deeper night prayer, Quran recitation, and heartfelt dua for forgiveness.";
    baseTags = ["ramadan", "forgiveness", "salah", "hope"];
    wishEn = "Ramadan Mubarak! May Allah accept your fasting, qiyam, and sincere duas in these blessed nights.";
    wishBn = "রমজানের শেষ দশকের বরকতময় রাতগুলোতে আল্লাহ আপনার ইবাদত, তিলাওয়াত ও দোয়া কবুল করুন।";
  } else if (day.hijriMonth === 9) {
    theme = "Blessed Month of Ramadan — Fasting & Quran";
    philosophy = "Ramadan is a season of spiritual renewal, patience in fasting, and closeness to the Book of Allah.";
    baseTags = ["ramadan", "fasting", "patience", "forgiveness"];
    wishEn = "Ramadan Mubarak! Wishing you a day of taqwa, peace, and blessed Quran recitation.";
    wishBn = "রমজান মুবারক! আপনার রোজা, তিলাওয়াত ও তাকওয়া অর্জনের পথ আল্লাহ সহজ ও বরকতময় করুন।";
  } else if (day.hijriMonth === 12 && day.hijriDay === 9) {
    theme = "Day of Arafah — Sincere Dua & Forgiveness";
    philosophy = "The Day of Arafah is a pinnacle of humility, repentance, and hope in Allah's boundless mercy.";
    baseTags = ["sacrifice", "forgiveness", "fasting", "hope"];
    wishEn = "Blessed Day of Arafah! May Allah accept your fast and answer every sincere prayer.";
    wishBn = "আরাফার দিনের মোবারকবাদ! আল্লাহ আপনার সিয়াম ও মনের প্রতিটি নেক দোয়া কবুল করুন।";
  } else if (day.hijriMonth === 12 && day.hijriDay === 10) {
    theme = "Eid al-Adha — Sacrifice, Obedience & Charity";
    philosophy = "Eid al-Adha reminds us of Prophet Ibrahim's devotion and calls us to share joy and charity with everyone.";
    baseTags = ["eid", "sacrifice", "charity", "gratitude"];
    wishEn = "Eid Mubarak! May Allah accept your sacrifice and bless your home with peace and generosity.";
    wishBn = "ঈদুল আজহার শুভেচ্ছা! আল্লাহ আপনার কুরবানি কবুল করুন এবং ঘরে ঘরে শান্তি ও বরকত দান করুন।";
  } else if (day.hijriMonth === 10 && day.hijriDay === 1) {
    theme = "Eid al-Fitr — Gratitude & Celebration";
    philosophy = "After a month of devotion, Eid al-Fitr celebrates Allah's guidance through gratitude and Zakat al-Fitr.";
    baseTags = ["eid", "gratitude", "charity"];
    wishEn = "Eid al-Fitr Mubarak! Taqabbalallahu minna wa minkum — may Allah accept our good deeds.";
    wishBn = "ঈদুল ফিতরের শুভেচ্ছা! তাকাব্বালাল্লাহু মিন্না ওয়া মিনকুম — আল্লাহ আমাদের নেক আমল কবুল করুন।";
  } else if (day.hijriMonth === 1 && (day.hijriDay === 1 || day.hijriDay === 10)) {
    theme = day.hijriDay === 10 ? "Day of Ashura — Reflection & Fast" : "Islamic New Year — Renewed Intention";
    philosophy = "Muharram calls believers to reflect on faith, patience, and renewal of righteous intentions.";
    baseTags = ["muharram", "fasting", "patience", "hope"];
    wishEn = "Wishing you a spiritually uplifting and blessed day in the sacred month of Muharram.";
    wishBn = "পবিত্র মুহাররম মাসে আল্লাহ আপনাকে ধৈর্য, নেক আমল এবং আত্মশুদ্ধির তাওফিক দিন।";
  } else if (day.weekday === "Friday") {
    theme = "Blessed Day of Jumu'ah";
    philosophy = "Friday is the weekly Eid of believers—a day for Surah Al-Kahf, salawat, and gathering for remembrance.";
    baseTags = ["jumuah", "salah", "hope", "gratitude"];
    wishEn = "Jumu'ah Mubarak! May your Friday be filled with light, answered duas, and abundant salawat.";
    wishBn = "জুমার মোবারক! আজকের দিনে আল্লাহ আপনার দোয়া কবুল করুন এবং হৃদয়ে প্রশান্তি দান করুন।";
  } else if (day.weekday === "Monday" || day.weekday === "Thursday") {
    const slot = DAILY_ROTATION[day.hijriDay % DAILY_ROTATION.length]!;
    theme = `${day.weekday} Mindfulness & Sunnah Reflection`;
    philosophy = "Mondays and Thursdays are days when deeds are presented—ideal for gratitude, mindful fasting, and gentle speech.";
    baseTags = Array.from(new Set(["fasting", ...slot.tags]));
    wishEn = slot.wishEn;
    wishBn = slot.wishBn;
  } else {
    const slot = DAILY_ROTATION[day.hijriDay % DAILY_ROTATION.length]!;
    theme = slot.theme;
    philosophy = slot.philosophy;
    baseTags = slot.tags;
    wishEn = slot.wishEn;
    wishBn = slot.wishBn;
  }

  const recommendedTags = Array.from(new Set([...eventTags, ...baseTags]));
  const wishesMessage =
    language === "bn" ? wishBn : language === "en" ? wishEn : `${wishBn}\n${wishEn}`;

  return {
    gregorianDate: day.gregorianDate,
    hijriDateLabel: hijriLabel,
    weekday: day.weekday,
    theme,
    philosophy,
    wishesMessage,
    recommendedTags,
    activeEvents: eventNames,
  };
}

function rankByTags<T extends { id: string; lastDeliveredAt: Date | null; deliveryCount: number }>(
  items: T[],
  getTags: (item: T) => string[],
  targetTags: string[],
  avoidanceDays: number,
  now: Date
): T | null {
  if (items.length === 0) return null;
  const tagSet = new Set(targetTags.map((t) => t.toLowerCase()));
  const cutoff = new Date(now.getTime() - avoidanceDays * 86400000);

  const scored = items.map((item) => {
    const itemTags = new Set(getTags(item).map((t) => t.toLowerCase()));
    let overlap = 0;
    for (const t of tagSet) {
      if (itemTags.has(t)) overlap += 1;
    }
    const recent = Boolean(item.lastDeliveredAt && item.lastDeliveredAt >= cutoff);
    return {
      item,
      overlap,
      recent,
      lastTs: item.lastDeliveredAt ? item.lastDeliveredAt.getTime() : 0,
    };
  });

  scored.sort((a, b) => {
    if (a.recent !== b.recent) return a.recent ? 1 : -1;
    if (a.overlap !== b.overlap) return b.overlap - a.overlap;
    if (a.item.deliveryCount !== b.item.deliveryCount) {
      return a.item.deliveryCount - b.item.deliveryCount;
    }
    if (a.lastTs !== b.lastTs) return a.lastTs - b.lastTs;
    return a.item.id.localeCompare(b.item.id);
  });

  return scored[0]?.item ?? null;
}

export async function recommendAudioForTags(
  tags: string[],
  avoidanceDays = 14,
  now: Date = new Date()
): Promise<AudioAsset | null> {
  const res = await findAudioForContext({ tags, avoidanceDays, now, useAi: false });
  return res.selectedAudio;
}

export async function findAudioForContext(input: {
  query?: string;
  tags?: string[];
  surahNumber?: number | null;
  dayPhilosophy?: string;
  eventName?: string;
  avoidanceDays?: number;
  now?: Date;
  useAi?: boolean;
  aiFetchImpl?: typeof fetch;
}): Promise<{
  selectedAudio: AudioAsset | null;
  rankedMatches: Array<{ audio: AudioAsset; score: number }>;
  reason: string | null;
  recommendedSurahNumber: number | null;
  usedAi: boolean;
}> {
  const now = input.now ?? new Date();
  const avoidanceDays = input.avoidanceDays ?? 14;
  const cutoff = new Date(now.getTime() - avoidanceDays * 86400000);
  const tagSet = new Set((input.tags ?? []).map((t) => t.toLowerCase()));
  const queryTerms = (input.query ?? "")
    .toLowerCase()
    .split(/\s+/)
    .map((w) => w.trim())
    .filter((w) => w.length > 1);

  const approvedAudio = await prisma.audioAsset.findMany({
    where: { status: ContentStatus.APPROVED },
  });

  if (approvedAudio.length === 0) {
    return {
      selectedAudio: null,
      rankedMatches: [],
      reason: "No APPROVED audio assets found in the Audio Library.",
      recommendedSurahNumber: input.surahNumber ?? null,
      usedAi: false,
    };
  }

  const scored = approvedAudio.map((audio) => {
    let score = 0;
    const audioTags = new Set(audio.tags.map((t) => t.toLowerCase()));
    for (const tag of tagSet) {
      if (audioTags.has(tag)) score += 3;
    }

    if (input.surahNumber && audio.surahNumber === input.surahNumber) {
      score += 6;
    }

    const haystack = [
      audio.title,
      audio.performer ?? "",
      audio.category,
      audio.description ?? "",
      ...audio.tags,
    ]
      .join(" ")
      .toLowerCase();

    for (const term of queryTerms) {
      if (haystack.includes(term)) score += 2;
    }

    const recent = Boolean(audio.lastDeliveredAt && audio.lastDeliveredAt >= cutoff);
    return {
      audio,
      score,
      recent,
      lastTs: audio.lastDeliveredAt ? audio.lastDeliveredAt.getTime() : 0,
    };
  });

  scored.sort((a, b) => {
    if (a.recent !== b.recent) return a.recent ? 1 : -1;
    if (a.score !== b.score) return b.score - a.score;
    if (a.audio.deliveryCount !== b.audio.deliveryCount) {
      return a.audio.deliveryCount - b.audio.deliveryCount;
    }
    if (a.lastTs !== b.lastTs) return a.lastTs - b.lastTs;
    return a.audio.id.localeCompare(b.audio.id);
  });

  let selectedAudio: AudioAsset | null = scored[0]?.audio ?? null;
  let reason: string | null = selectedAudio
    ? `Matched by tags/context (score ${scored[0]!.score})`
    : null;
  let recommendedSurahNumber: number | null = input.surahNumber ?? selectedAudio?.surahNumber ?? null;
  let usedAi = false;

  if (input.useAi) {
    const aiResult = await findBestAudioWithAi({
      query: input.query,
      dayPhilosophy: input.dayPhilosophy,
      eventName: input.eventName,
      surahNumber: input.surahNumber,
      tags: input.tags ?? [],
      audioCandidates: scored.slice(0, 25).map(({ audio }) => ({
        id: audio.id,
        title: audio.title,
        type: audio.category,
        tags: audio.tags,
        reference: audio.performer,
        surahNumber: audio.surahNumber,
        description: audio.description,
      })),
      fetchImpl: input.aiFetchImpl,
    });

    if (aiResult) {
      usedAi = true;
      reason = aiResult.reason;
      recommendedSurahNumber = aiResult.recommendedSurahNumber ?? recommendedSurahNumber;
      if (aiResult.selectedAudioId) {
        const aiMatch = approvedAudio.find((a) => a.id === aiResult.selectedAudioId);
        if (aiMatch) {
          selectedAudio = aiMatch;
        }
      }
    }
  }

  return {
    selectedAudio,
    rankedMatches: scored.slice(0, 10).map((s) => ({ audio: s.audio, score: s.score })),
    reason,
    recommendedSurahNumber,
    usedAi,
  };
}

export async function recommendDailyPackage(options: {
  gregorianDate?: string;
  useAi?: boolean;
  aiFetchImpl?: typeof fetch;
} = {}) {
  const settings = await prisma.appSettings.findUnique({ where: { id: "default" } });
  const timezone = settings?.timezone || process.env.APP_TIMEZONE || "Asia/Dhaka";
  const avoidanceDays = settings?.duplicateAvoidanceDays ?? 14;
  const language = settings?.defaultLanguage ?? "both";
  const now = new Date();
  const targetDate = options.gregorianDate || formatGregorianDate(nowInTimezone(timezone, now));

  const day = await resolveCalendarDay(targetDate);
  const matchingEvents = await getEventsMatchingDay(day, timezone);
  const perspective = resolveDailyPerspective(day, matchingEvents, language);

  const [approvedContents, approvedAudios] = await Promise.all([
    prisma.content.findMany({
      where: { status: ContentStatus.APPROVED },
      include: { tags: { include: { tag: true } } },
    }),
    prisma.audioAsset.findMany({
      where: { status: ContentStatus.APPROVED },
    }),
  ]);

  const ayatCandidates = approvedContents.filter((c) => c.contentType === ContentType.QURAN_AYAT);
  const surahCandidates = approvedContents.filter(
    (c) => c.contentType === ContentType.SURAH || c.contentType === ContentType.DUA
  );

  // Deterministic tag-based picks
  let selectedAyat: MatchableContent | null = rankByTags(
    ayatCandidates.length ? ayatCandidates : approvedContents,
    (c) => c.tags.map((t) => t.tag.slug),
    perspective.recommendedTags,
    avoidanceDays,
    now
  );
  let selectedSurah: MatchableContent | null = rankByTags(
    surahCandidates,
    (c) => c.tags.map((t) => t.tag.slug),
    perspective.recommendedTags,
    avoidanceDays,
    now
  );
  let selectedAudio: AudioAsset | null = rankByTags(
    approvedAudios,
    (a) => a.tags,
    perspective.recommendedTags,
    avoidanceDays,
    now
  );

  let usedAi = false;
  let aiRationale: string | null = null;

  const shouldTryAi =
    options.useAi ?? Boolean(settings?.aiRecommendationEnabled || settings?.aiWishesEnabled);

  if (shouldTryAi) {
    const aiResult = await generatePerspectiveWithAi({
      gregorianDate: targetDate,
      hijriDateLabel: perspective.hijriDateLabel,
      weekday: perspective.weekday,
      language,
      dayTheme: perspective.theme,
      events: perspective.activeEvents,
      ayatCandidates: ayatCandidates.map((c) => ({
        id: c.id,
        title: c.title,
        type: c.contentType,
        tags: c.tags.map((t) => t.tag.slug),
        reference: c.sourceReference,
      })),
      surahCandidates: surahCandidates.map((c) => ({
        id: c.id,
        title: c.title,
        type: c.contentType,
        tags: c.tags.map((t) => t.tag.slug),
        reference: c.sourceReference,
      })),
      audioCandidates: approvedAudios.map((a) => ({
        id: a.id,
        title: a.title,
        type: a.category,
        tags: a.tags,
        reference: a.performer,
        surahNumber: a.surahNumber,
        description: a.description,
      })),
      fetchImpl: options.aiFetchImpl,
    });

    if (aiResult) {
      usedAi = true;
      perspective.philosophy = aiResult.dayPhilosophy;
      perspective.wishesMessage = aiResult.wishesMessage;
      aiRationale = aiResult.rationale ?? null;

      if (aiResult.selectedAyatId) {
        const found = approvedContents.find((c) => c.id === aiResult.selectedAyatId);
        if (found) selectedAyat = found;
      }
      if (aiResult.selectedSurahId) {
        const found = approvedContents.find((c) => c.id === aiResult.selectedSurahId);
        if (found) selectedSurah = found;
      }
      if (aiResult.selectedAudioId) {
        const found = approvedAudios.find((a) => a.id === aiResult.selectedAudioId);
        if (found) selectedAudio = found;
      }
    }
  }

  const primaryContent = selectedAyat ?? selectedSurah ?? null;
  let apiAudioFallback: {
    audioUrl: string;
    audioTitle: string;
    audioPerformer: string;
  } | null = null;

  if (!selectedAudio && !primaryContent?.audioUrl && primaryContent?.surahNumber) {
    try {
      const firstAyah = primaryContent.ayatRange
        ? Number(primaryContent.ayatRange.split("-")[0])
        : null;
      const apiRes =
        firstAyah && !Number.isNaN(firstAyah)
          ? await fetchAyatAudioFromApi(primaryContent.surahNumber, firstAyah)
          : await fetchSurahAudioFromApi(primaryContent.surahNumber);
      apiAudioFallback = {
        audioUrl: apiRes.audioUrl,
        audioTitle: apiRes.title,
        audioPerformer: apiRes.performer,
      };
    } catch {
      apiAudioFallback = null;
    }
  }

  const readableGregorian = formatReadableGregorian(targetDate, timezone);

  const sections: string[] = [
    `🌙 ${perspective.theme}`,
    `${perspective.hijriDateLabel} | ${readableGregorian}`,
    perspective.wishesMessage,
  ];

  if (primaryContent) {
    sections.push(`📌 ${primaryContent.title}`);
    if (primaryContent.arabicText) sections.push(primaryContent.arabicText);
    if (language !== "en" && primaryContent.translationBn) sections.push(primaryContent.translationBn);
    if (language !== "bn" && primaryContent.translationEn) sections.push(primaryContent.translationEn);
    if (primaryContent.sourceReference) {
      sections.push(`📖 Reference:\n${primaryContent.sourceReference}`);
    }
    if (primaryContent.reflection) {
      sections.push(`💡 Reflection:\n${primaryContent.reflection}`);
    }
  }

  if (selectedAudio) {
    sections.push(
      `🎧 Audio Tilawat / Dua:\n${selectedAudio.title}${
        selectedAudio.performer ? ` — ${selectedAudio.performer}` : ""
      }`
    );
  }

  sections.push("— Daily Noor");

  return {
    perspective,
    recommendedAyat: selectedAyat,
    recommendedSurah: selectedSurah,
    recommendedAudio: selectedAudio,
    audioUrl: selectedAudio?.audioUrl || primaryContent?.audioUrl || apiAudioFallback?.audioUrl || null,
    audioTitle:
      selectedAudio?.title ||
      primaryContent?.audioTitle ||
      apiAudioFallback?.audioTitle ||
      primaryContent?.title ||
      null,
    audioPerformer:
      selectedAudio?.performer ||
      primaryContent?.audioPerformer ||
      apiAudioFallback?.audioPerformer ||
      null,
    renderedMessage: sections.join("\n\n"),
    usedAi,
    aiRationale,
  };
}
