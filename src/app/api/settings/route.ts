import { NextRequest } from "next/server";
import { ConflictPolicy } from "@prisma/client";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireAdmin } from "@/modules/auth/require-admin";
import { apiOk, handleApiError } from "@/lib/api-response";
import { isValidTimezone } from "@/lib/timezone";
import { getActiveAiProvider, getEnv, isAiConfigured, isR2Configured, isTelegramLiveEnabled } from "@/lib/env";
import { validateTemplatePlaceholders } from "@/modules/templates/service";

const settingsUpdateSchema = z.object({
  appName: z.string().min(2).max(100).optional(),
  timezone: z.string().refine(isValidTimezone, "Invalid IANA timezone").optional(),
  defaultLanguage: z.enum(["bn", "en", "both"]).optional(),
  defaultDeliveryTime: z.string().regex(/^\d{2}:\d{2}$/).optional(),
  hijriCalculationMethod: z.number().int().min(0).max(15).optional(),
  hijriAdjustment: z.number().int().min(-3).max(3).optional(),
  calendarSyncIntervalMinutes: z.number().int().min(30).max(10080).optional(),
  botUsername: z.string().max(100).optional().nullable(),
  adminTestChatId: z.string().max(100).optional().nullable(),
  welcomeMessage: z.string().min(5).max(2000).optional(),
  unsubscribeMessage: z.string().min(5).max(2000).optional(),
  automationEnabled: z.boolean().optional(),
  defaultRetryLimit: z.number().int().min(1).max(10).optional(),
  duplicateAvoidanceDays: z.number().int().min(0).max(90).optional(),
  conflictPolicy: z.nativeEnum(ConflictPolicy).optional(),
  deliveryRatePerSecond: z.number().int().min(1).max(30).optional(),
  dailyPerspectiveEnabled: z.boolean().optional(),
  aiRecommendationEnabled: z.boolean().optional(),
  aiWishesEnabled: z.boolean().optional(),
  templates: z
    .array(
      z.object({
        id: z.string(),
        body: z.string().min(5).max(4000),
      })
    )
    .optional(),
});

export async function GET() {
  try {
    await requireAdmin();
    const [settings, templates, overrides] = await Promise.all([
      prisma.appSettings.upsert({
        where: { id: "default" },
        update: {},
        create: { id: "default" },
      }),
      prisma.messageTemplate.findMany({ orderBy: { key: "asc" } }),
      prisma.calendarOverride.findMany({ orderBy: { gregorianDate: "desc" } }),
    ]);

    const env = getEnv();
    const activeAi = getActiveAiProvider();
    return apiOk({
      settings,
      templates,
      overrides,
      environmentStatus: {
        telegramMode: isTelegramLiveEnabled() ? "live" : "mock",
        botTokenConfigured: env.TELEGRAM_BOT_TOKEN.trim().length > 0,
        adminTestChatIdFromEnv: env.TELEGRAM_ADMIN_CHAT_ID ? true : false,
        r2Configured: isR2Configured(),
        r2BucketName: env.R2_BUCKET_NAME || null,
        aiConfigured: isAiConfigured(),
        aiProvider: activeAi.provider,
        aiModel: activeAi.model,
      },
    });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function PATCH(req: NextRequest) {
  try {
    await requireAdmin();
    const body = await req.json();
    const parsed = settingsUpdateSchema.parse(body);

    const { templates, ...settingsData } = parsed;

    if (templates) {
      for (const tpl of templates) {
        const validation = validateTemplatePlaceholders(tpl.body);
        if (!validation.valid) {
          throw new Error(`Unsupported placeholders: ${validation.unsupported.join(", ")}`);
        }
      }
    }

    const updated = await prisma.$transaction(async (tx) => {
      if (templates) {
        for (const tpl of templates) {
          await tx.messageTemplate.update({
            where: { id: tpl.id },
            data: { body: tpl.body },
          });
        }
      }

      return tx.appSettings.upsert({
        where: { id: "default" },
        update: settingsData,
        create: { id: "default", ...settingsData },
      });
    });

    const allTemplates = await prisma.messageTemplate.findMany({ orderBy: { key: "asc" } });
    return apiOk({ settings: updated, templates: allTemplates });
  } catch (err) {
    return handleApiError(err);
  }
}
