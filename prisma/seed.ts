import {
  CalendarType,
  ConflictPolicy,
  ContentSelectionMode,
  ContentStatus,
  ContentType,
  EventType,
  PrismaClient,
  RecurrenceType,
  TemplateType,
} from "@prisma/client";

const prisma = new PrismaClient();

const DEFAULT_TEMPLATES: Array<{
  key: string;
  name: string;
  type: TemplateType;
  body: string;
}> = [
  {
    key: "DAILY_REMINDER",
    name: "Daily Reminder",
    type: TemplateType.DAILY_REMINDER,
    body: `🌿 {{event_name}}

{{hijri_date}} | {{gregorian_date}}

{{title}}

{{arabic_text}}

{{translation_bn}}

{{translation_en}}

📖 Reference:
{{reference}}

💡 Reflection:
{{reflection}}

— Daily Noor`,
  },
  {
    key: "ISLAMIC_EVENT",
    name: "Islamic Event Reminder",
    type: TemplateType.ISLAMIC_EVENT,
    body: `🌙 {{event_name}}

{{hijri_date}}

{{arabic_text}}

{{translation_bn}}

{{translation_en}}

📖 Reference:
{{reference}}

💡 Reflection:
{{reflection}}

— Daily Noor`,
  },
  {
    key: "CUSTOM_EVENT",
    name: "Custom Event Reminder",
    type: TemplateType.CUSTOM_EVENT,
    body: `📌 {{event_name}}

{{gregorian_date}} ({{hijri_date}})

{{title}}

{{arabic_text}}

{{translation_bn}}

{{translation_en}}

📖 Reference:
{{reference}}

💡 Reflection:
{{reflection}}

— Daily Noor`,
  },
  {
    key: "BROADCAST",
    name: "Broadcast Message",
    type: TemplateType.BROADCAST,
    body: `📣 {{title}}

{{arabic_text}}

{{translation_bn}}

{{translation_en}}

💡 Reflection:
{{reflection}}

📖 Reference:
{{reference}}

— Daily Noor`,
  },
];

const TOPIC_TAGS = [
  { name: "Gratitude", slug: "gratitude", description: "Shukr and thankfulness to Allah" },
  { name: "Patience", slug: "patience", description: "Sabr through hardship and ease" },
  { name: "Forgiveness", slug: "forgiveness", description: "Istighfar and repentance" },
  { name: "Fasting", slug: "fasting", description: "Sawm, Ramadan, and voluntary fasts" },
  { name: "Charity", slug: "charity", description: "Sadaqah, Zakat, and generosity" },
  { name: "Salah", slug: "salah", description: "Daily prayer and devotion" },
  { name: "Tawakkul", slug: "tawakkul", description: "Reliance and trust in Allah" },
  { name: "Morning", slug: "morning", description: "Morning adhkar and reflections" },
  { name: "Evening", slug: "evening", description: "Evening adhkar and reflections" },
  { name: "Ramadan", slug: "ramadan", description: "Month of the Quran and mercy" },
  { name: "Jumu'ah", slug: "jumuah", description: "Friday blessings and reminders" },
  { name: "Sacrifice", slug: "sacrifice", description: "Dhul Hijjah, Arafah, and Eid al-Adha" },
  { name: "Hope", slug: "hope", description: "Hope in Allah's mercy" },
  { name: "Muharram", slug: "muharram", description: "Islamic New Year and Ashura" },
  { name: "Eid", slug: "eid", description: "Eid celebrations and gratitude" },
];

const BUILTIN_EVENTS = [
  {
    slug: "islamic-new-year",
    name: "Islamic New Year",
    description: "1st of Muharram — beginning of the Hijri lunar year.",
    eventType: EventType.BUILTIN_ISLAMIC,
    calendarType: CalendarType.HIJRI,
    hijriMonth: 1,
    hijriDay: 1,
    recurrenceType: RecurrenceType.ANNUAL_HIJRI,
    topicTags: ["muharram", "hope", "gratitude"],
    priority: 90,
    deliveryTime: "06:30",
    contentSelectionMode: ContentSelectionMode.HYBRID,
    templateType: TemplateType.ISLAMIC_EVENT,
    isBuiltin: true,
    enabled: true,
  },
  {
    slug: "ashura",
    name: "Day of Ashura",
    description: "10th of Muharram — recommended day of fasting and reflection.",
    eventType: EventType.BUILTIN_ISLAMIC,
    calendarType: CalendarType.HIJRI,
    hijriMonth: 1,
    hijriDay: 10,
    recurrenceType: RecurrenceType.ANNUAL_HIJRI,
    topicTags: ["muharram", "fasting", "forgiveness", "patience"],
    priority: 95,
    deliveryTime: "06:00",
    contentSelectionMode: ContentSelectionMode.HYBRID,
    templateType: TemplateType.ISLAMIC_EVENT,
    isBuiltin: true,
    enabled: true,
  },
  {
    slug: "ramadan-begins",
    name: "Ramadan Begins",
    description: "1st of Ramadan — beginning of the blessed month of fasting.",
    eventType: EventType.BUILTIN_ISLAMIC,
    calendarType: CalendarType.HIJRI,
    hijriMonth: 9,
    hijriDay: 1,
    recurrenceType: RecurrenceType.ANNUAL_HIJRI,
    topicTags: ["ramadan", "fasting", "forgiveness"],
    priority: 100,
    deliveryTime: "05:30",
    contentSelectionMode: ContentSelectionMode.HYBRID,
    templateType: TemplateType.ISLAMIC_EVENT,
    isBuiltin: true,
    enabled: true,
  },
  {
    slug: "last-ten-nights-ramadan",
    name: "Last Ten Nights of Ramadan",
    description: "21st to end of Ramadan — seeking Laylatul Qadr in devotion and dua.",
    eventType: EventType.BUILTIN_ISLAMIC,
    calendarType: CalendarType.HIJRI,
    hijriMonth: 9,
    hijriDay: 21,
    hijriEndMonth: 9,
    hijriEndDay: 30,
    recurrenceType: RecurrenceType.HIJRI_RANGE,
    topicTags: ["ramadan", "forgiveness", "hope", "salah"],
    priority: 95,
    deliveryTime: "20:00",
    contentSelectionMode: ContentSelectionMode.HYBRID,
    templateType: TemplateType.ISLAMIC_EVENT,
    isBuiltin: true,
    enabled: true,
  },
  {
    slug: "eid-al-fitr",
    name: "Eid al-Fitr",
    description: "1st of Shawwal — festival of breaking the fast, gratitude, and charity.",
    eventType: EventType.BUILTIN_ISLAMIC,
    calendarType: CalendarType.HIJRI,
    hijriMonth: 10,
    hijriDay: 1,
    recurrenceType: RecurrenceType.ANNUAL_HIJRI,
    topicTags: ["eid", "gratitude", "charity"],
    priority: 100,
    deliveryTime: "06:30",
    contentSelectionMode: ContentSelectionMode.HYBRID,
    templateType: TemplateType.ISLAMIC_EVENT,
    isBuiltin: true,
    enabled: true,
  },
  {
    slug: "first-ten-days-dhul-hijjah",
    name: "First Ten Days of Dhul Hijjah",
    description: "1st to 10th of Dhul Hijjah — blessed days for good deeds, dhikr, and charity.",
    eventType: EventType.BUILTIN_ISLAMIC,
    calendarType: CalendarType.HIJRI,
    hijriMonth: 12,
    hijriDay: 1,
    hijriEndMonth: 12,
    hijriEndDay: 10,
    recurrenceType: RecurrenceType.HIJRI_RANGE,
    topicTags: ["sacrifice", "gratitude", "charity"],
    priority: 85,
    deliveryTime: "06:30",
    contentSelectionMode: ContentSelectionMode.HYBRID,
    templateType: TemplateType.ISLAMIC_EVENT,
    isBuiltin: true,
    enabled: true,
  },
  {
    slug: "day-of-arafah",
    name: "Day of Arafah",
    description: "9th of Dhul Hijjah — day of sincere dua, forgiveness, and recommended fasting.",
    eventType: EventType.BUILTIN_ISLAMIC,
    calendarType: CalendarType.HIJRI,
    hijriMonth: 12,
    hijriDay: 9,
    recurrenceType: RecurrenceType.ANNUAL_HIJRI,
    topicTags: ["sacrifice", "forgiveness", "fasting"],
    priority: 100,
    deliveryTime: "06:00",
    contentSelectionMode: ContentSelectionMode.HYBRID,
    templateType: TemplateType.ISLAMIC_EVENT,
    isBuiltin: true,
    enabled: true,
  },
  {
    slug: "eid-al-adha",
    name: "Eid al-Adha",
    description: "10th of Dhul Hijjah — festival of sacrifice, obedience, and generosity.",
    eventType: EventType.BUILTIN_ISLAMIC,
    calendarType: CalendarType.HIJRI,
    hijriMonth: 12,
    hijriDay: 10,
    recurrenceType: RecurrenceType.ANNUAL_HIJRI,
    topicTags: ["eid", "sacrifice", "gratitude", "charity"],
    priority: 100,
    deliveryTime: "06:30",
    contentSelectionMode: ContentSelectionMode.HYBRID,
    templateType: TemplateType.ISLAMIC_EVENT,
    isBuiltin: true,
    enabled: true,
  },
  {
    slug: "jumuah-reminder",
    name: "Jumu'ah Reminder",
    description: "Weekly Friday reminder for Jumu'ah prayer, Surah Al-Kahf, and salawat.",
    eventType: EventType.BUILTIN_ISLAMIC,
    calendarType: CalendarType.GREGORIAN,
    recurrenceType: RecurrenceType.WEEKLY,
    recurrenceDayOfWeek: 5, // Friday
    topicTags: ["jumuah", "salah", "hope"],
    priority: 75,
    deliveryTime: "09:00",
    contentSelectionMode: ContentSelectionMode.HYBRID,
    templateType: TemplateType.ISLAMIC_EVENT,
    isBuiltin: true,
    enabled: true,
  },
];

const SEED_CONTENTS: Array<{
  title: string;
  contentType: ContentType;
  arabicText?: string;
  translationBn?: string;
  translationEn?: string;
  reflection?: string;
  sourceReference?: string;
  sourceUrl?: string;
  surahNumber?: number;
  ayatRange?: string;
  hadithCollection?: string;
  hadithReference?: string;
  status: ContentStatus;
  tagSlugs: string[];
}> = [
  {
    title: "With Hardship Comes Ease",
    contentType: ContentType.QURAN_AYAT,
    arabicText: "فَإِنَّ مَعَ الْعُسْرِ يُسْرًا ۝ إِنَّ مَعَ الْعُسْرِ يُسْرًا",
    translationBn: "নিশ্চয়ই কষ্টের সাথে স্বস্তি রয়েছে। নিশ্চয়ই কষ্টের সাথেই রয়েছে স্বস্তি।",
    translationEn: "So, surely with hardship comes ease. Surely with hardship comes ease.",
    reflection:
      "Allah repeats this promise twice to reassure the believer's heart: relief is never separated from patience and trust in Him.",
    sourceReference: "Surah Ash-Sharh (94:5-6)",
    sourceUrl: "https://quran.com/94/5-6",
    surahNumber: 94,
    ayatRange: "5-6",
    status: ContentStatus.APPROVED,
    tagSlugs: ["patience", "hope", "tawakkul", "morning"],
  },
  {
    title: "Remember Me, I Will Remember You",
    contentType: ContentType.QURAN_AYAT,
    arabicText: "فَاذْكُرُونِي أَذْكُرْكُمْ وَاشْكُرُوا لِي وَلَا تَكْفُرُونِ",
    translationBn: "অতএব তোমরা আমাকে স্মরণ করো, আমিও তোমাদের স্মরণ করবো। এবং আমার কৃতজ্ঞতা প্রকাশ করো, অকৃতজ্ঞ হয়ো না।",
    translationEn: "So remember Me; I will remember you. And be grateful to Me and do not deny Me.",
    reflection:
      "Begin and end your day with dhikr and gratitude—few acts are lighter on the tongue yet greater in blessing.",
    sourceReference: "Surah Al-Baqarah (2:152)",
    sourceUrl: "https://quran.com/2/152",
    surahNumber: 2,
    ayatRange: "152",
    status: ContentStatus.APPROVED,
    tagSlugs: ["gratitude", "morning", "evening"],
  },
  {
    title: "Fasting Prescribed for Taqwa",
    contentType: ContentType.QURAN_AYAT,
    arabicText:
      "يَا أَيُّهَا الَّذِينَ آمَنُوا كُتِبَ عَلَيْكُمُ الصِّيَامُ كَمَا كُتِبَ عَلَى الَّذِينَ مِن قَبْلِكُمْ لَعَلَّكُمْ تَتَّقُونَ",
    translationBn:
      "হে মুমিনগণ! তোমাদের ওপর সিয়াম ফরজ করা হয়েছে, যেমন ফরজ করা হয়েছিল তোমাদের পূর্ববর্তীদের ওপর, যাতে তোমরা তাকওয়া অর্জন করতে পারো।",
    translationEn:
      "O you who have believed, decreed upon you is fasting as it was decreed upon those before you that you may become righteous.",
    reflection:
      "Fasting is a school of sincerity and self-restraint that nurtures God-consciousness across Ramadan and voluntary fasts.",
    sourceReference: "Surah Al-Baqarah (2:183)",
    sourceUrl: "https://quran.com/2/183",
    surahNumber: 2,
    ayatRange: "183",
    status: ContentStatus.APPROVED,
    tagSlugs: ["ramadan", "fasting", "patience"],
  },
  {
    title: "Hasten to the Remembrance of Allah on Jumu'ah",
    contentType: ContentType.QURAN_AYAT,
    arabicText:
      "يَا أَيُّهَا الَّذِينَ آمَنُوا إِذَا نُودِيَ لِلصَّلَاةِ مِن يَوْمِ الْجُمُعَةِ فَاسْعَوْا إِلَىٰ ذِكْرِ اللَّهِ وَذَرُوا الْبَيْعَ ۚ ذَٰلِكُمْ خَيْرٌ لَّكُمْ إِن كُنتُمْ تَعْلَمُونَ",
    translationBn:
      "হে মুমিনগণ! জুমার দিন যখন সালাতের জন্য আহ্বান করা হয়, তখন তোমরা আল্লাহর স্মরণের দিকে ধাবিত হও এবং বেচাকেনা ত্যাগ করো। এটাই তোমাদের জন্য উত্তম, যদি তোমরা জানতে।",
    translationEn:
      "O you who have believed, when [the adhan] is called for the prayer on the day of Jumu'ah [Friday], then proceed to the remembrance of Allah and leave trade. That is better for you, if you only knew.",
    reflection:
      "Prioritize early arrival for Jumu'ah prayer, send abundant salawat upon the Prophet (peace be upon him), and make sincere dua.",
    sourceReference: "Surah Al-Jumu'ah (62:9)",
    sourceUrl: "https://quran.com/62/9",
    surahNumber: 62,
    ayatRange: "9",
    status: ContentStatus.APPROVED,
    tagSlugs: ["jumuah", "salah"],
  },
  {
    title: "Dua Seeking Mercy and Forgiveness",
    contentType: ContentType.DUA,
    arabicText: "رَبَّنَا لَا تُؤَاخِذْنَا إِن نَّسِينَا أَوْ أَخْطَأْنَا",
    translationBn: "হে আমাদের রব! আমরা যদি ভুলে যাই অথবা ভুল করি, তবে আমাদের পাকড়াও করবেন না।",
    translationEn: "Our Lord, do not impose blame upon us if we have forgotten or erred.",
    reflection:
      "A comprehensive Quranic supplication for forgiveness, humility, and reliance on Allah's vast mercy.",
    sourceReference: "Surah Al-Baqarah (2:286)",
    sourceUrl: "https://quran.com/2/286",
    surahNumber: 2,
    ayatRange: "286",
    status: ContentStatus.APPROVED,
    tagSlugs: ["forgiveness", "hope", "ramadan"],
  },
  {
    title: "Welcoming Dhul Hijjah and Sacrifice",
    contentType: ContentType.ISLAMIC_NOTE,
    translationBn:
      "জিলহজের প্রথম দশ দিন, আরাফার দিন এবং ঈদুল আজহা আমাদের ত্যাগ, কৃতজ্ঞতা ও অভাবীদের প্রতি সহমর্মিতার শিক্ষা দেয়।",
    translationEn:
      "The first ten days of Dhul Hijjah, the Day of Arafah, and Eid al-Adha invite us to sincere devotion, remembrance, and generosity toward those in need.",
    reflection:
      "Increase takbir, tahlil, tahmid, and charitable giving during these blessed days.",
    sourceReference: "Editorial Reflection — Daily Noor",
    status: ContentStatus.APPROVED,
    tagSlugs: ["sacrifice", "charity", "gratitude", "eid"],
  },
  {
    title: "Muharram & Ashura Reflection",
    contentType: ContentType.ISLAMIC_NOTE,
    translationBn:
      "মুহাররম মাস ও আশুরার দিন আমাদের নতুন হিজরি বছরের শুরুতে আত্মশুদ্ধি, নফল সিয়াম এবং ধৈর্যের কথা স্মরণ করিয়ে দেয়।",
    translationEn:
      "The month of Muharram and the Day of Ashura remind us to renew our intentions at the start of the Hijri year through gratitude, reflection, and recommended fasting.",
    reflection:
      "Consider observing the Sunnah fast and renewing your spiritual goals for the Hijri year ahead.",
    sourceReference: "Editorial Reflection — Daily Noor",
    status: ContentStatus.APPROVED,
    tagSlugs: ["muharram", "fasting", "hope"],
  },
  {
    title: "Morning Intention & Gratitude Reminder",
    contentType: ContentType.MORNING_REMINDER,
    translationBn:
      "সুপ্রভাত! আজকের দিনটি শুরু করুন বিসমিল্লাহ বলে, ফজরের পর আল্লাহর জিকির এবং হালাল রিজিকের দোয়ার মাধ্যমে।",
    translationEn:
      "Begin your morning with Bismillah, sincere gratitude for a new day, and trust in Allah's guidance.",
    reflection: "Small, consistent daily deeds are most beloved to Allah.",
    sourceReference: "Editorial Morning Note — Daily Noor",
    status: ContentStatus.APPROVED,
    tagSlugs: ["morning", "tawakkul", "gratitude"],
  },
  {
    title: "Evening Reflection & Istighfar (Draft — Verify Reference)",
    contentType: ContentType.HADITH,
    translationEn:
      "Placeholder draft item demonstrating review workflow before approval. Add verified Arabic text, exact hadith collection, and number before approving.",
    reflection: "Verify exact narration text and authentic reference prior to changing status to Approved.",
    hadithCollection: "Pending Verification",
    hadithReference: "Verify before approval",
    status: ContentStatus.DRAFT,
    tagSlugs: ["evening", "forgiveness"],
  },
];

async function main() {
  await prisma.appSettings.upsert({
    where: { id: "default" },
    update: {},
    create: {
      id: "default",
      appName: "Daily Noor",
      timezone: process.env.APP_TIMEZONE || "Asia/Dhaka",
      defaultLanguage: "bn",
      defaultDeliveryTime: "06:00",
      hijriCalculationMethod: 1,
      hijriAdjustment: 0,
      calendarSyncIntervalMinutes: 720,
      adminTestChatId: process.env.TELEGRAM_ADMIN_CHAT_ID || null,
      automationEnabled: process.env.AUTOMATION_ENABLED === "true",
      defaultRetryLimit: 3,
      duplicateAvoidanceDays: 14,
      conflictPolicy: ConflictPolicy.HIGHEST_PRIORITY,
      deliveryRatePerSecond: 20,
    },
  });

  for (const tpl of DEFAULT_TEMPLATES) {
    await prisma.messageTemplate.upsert({
      where: { key: tpl.key },
      update: {},
      create: {
        key: tpl.key,
        name: tpl.name,
        type: tpl.type,
        body: tpl.body,
        isDefault: true,
      },
    });
  }

  const tagMap = new Map<string, string>();
  for (const tag of TOPIC_TAGS) {
    const saved = await prisma.tag.upsert({
      where: { slug: tag.slug },
      update: { name: tag.name, description: tag.description },
      create: tag,
    });
    tagMap.set(tag.slug, saved.id);
  }

  for (const ev of BUILTIN_EVENTS) {
    await prisma.event.upsert({
      where: { slug: ev.slug },
      update: {},
      create: ev,
    });
  }

  const existingContentCount = await prisma.content.count();
  if (existingContentCount === 0) {
    for (const item of SEED_CONTENTS) {
      const { tagSlugs, ...contentData } = item;
      const created = await prisma.content.create({
        data: contentData,
      });

      for (const slug of tagSlugs) {
        const tagId = tagMap.get(slug);
        if (tagId) {
          await prisma.contentTag.create({
            data: { contentId: created.id, tagId },
          });
        }
      }
    }
  }

  // Create default daily morning reminder schedule if none exist
  const existingScheduleCount = await prisma.schedule.count();
  if (existingScheduleCount === 0) {
    await prisma.schedule.create({
      data: {
        name: "Daily Morning Reflection",
        description: "Sends an approved morning reminder or Quranic verse each morning.",
        recurrenceType: RecurrenceType.DAILY,
        timeOfDay: "06:30",
        timezone: process.env.APP_TIMEZONE || "Asia/Dhaka",
        topicTags: ["morning", "gratitude", "hope", "patience"],
        templateType: TemplateType.DAILY_REMINDER,
        enabled: true,
      },
    });
  }

  console.log("Daily Noor seed completed successfully.");
}

main()
  .catch((err) => {
    console.error("Seed error:", err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
