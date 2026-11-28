import { NextRequest } from "next/server";
import { z } from "zod";
import { requireAdmin } from "@/modules/auth/require-admin";
import { apiOk, handleApiError } from "@/lib/api-response";
import { getTelegramTransport } from "@/services/telegram/client";
import { prisma } from "@/lib/prisma";
import { escapeTelegramHtml } from "@/modules/templates/service";

const testActionSchema = z.object({
  action: z.enum(["test_connection", "send_test_message"]),
  chatId: z.string().optional(),
  message: z.string().max(2000).optional(),
});

export async function POST(req: NextRequest) {
  try {
    await requireAdmin();
    const body = await req.json();
    const parsed = testActionSchema.parse(body);
    const transport = getTelegramTransport();

    if (parsed.action === "test_connection") {
      const status = await transport.testConnection();
      if (status.connected && status.botUsername) {
        await prisma.appSettings.update({
          where: { id: "default" },
          data: { botUsername: status.botUsername },
        });
      }
      return apiOk(status);
    }

    const settings = await prisma.appSettings.findUnique({ where: { id: "default" } });
    const targetChatId =
      parsed.chatId?.trim() ||
      settings?.adminTestChatId?.trim() ||
      process.env.TELEGRAM_ADMIN_CHAT_ID?.trim();

    if (!targetChatId) {
      throw new Error("Admin test chat ID is not configured.");
    }

    const text = parsed.message?.trim()
      ? escapeTelegramHtml(parsed.message.trim())
      : "🌙 <b>Daily Noor Test Message</b>\n\nAssalamu Alaikum! Your Telegram delivery channel is working properly.";

    const res = await transport.sendMessage({
      chatId: targetChatId,
      htmlText: text,
    });

    if (!res.ok) {
      throw new Error(res.errorMessage || "Failed to send test message");
    }

    return apiOk(res);
  } catch (err) {
    return handleApiError(err);
  }
}
