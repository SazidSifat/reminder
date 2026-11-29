import { AudioCategory, ContentStatus } from "@prisma/client";
import { Bot, GrammyError, InlineKeyboard, InputFile, Keyboard } from "grammy";
import { getEnv, isTelegramLiveEnabled } from "@/lib/env";
import { logger } from "@/lib/logger";
import { prisma } from "@/lib/prisma";
import { resolveAudioForTelegram } from "@/lib/audio-storage";
import {
  deactivateTelegramSubscriber,
  upsertTelegramSubscriber,
} from "@/modules/subscribers/service";
import { escapeTelegramHtml, splitTelegramMessage } from "@/modules/templates/service";

export const SURAH_MENU_BUTTON_LABEL = "🎧 Surah List";

async function resolveGrammyAudioInput(audioUrl?: string | null): Promise<InputFile | string | null> {
  const resolved = await resolveAudioForTelegram(audioUrl);
  if (!resolved) return null;
  if (resolved.type === "file") {
    return new InputFile(resolved.filePath, resolved.fileName);
  }
  if (resolved.type === "buffer") {
    return new InputFile(resolved.buffer, resolved.fileName);
  }
  return resolved.url;
}

export interface TelegramSendResult {
  ok: boolean;
  messageId?: string;
  mode: "mock" | "live";
  errorCode?: string;
  errorMessage?: string;
  retryAfterSeconds?: number;
  isBlockedOrDeactivated?: boolean;
  isTransient?: boolean;
}

export interface TelegramAckTarget {
  type: "broadcast" | "occurrence";
  id: string;
}

export interface TelegramTransport {
  sendMessage(params: {
    chatId: string;
    htmlText: string;
    audioUrl?: string | null;
    audioTitle?: string | null;
    audioPerformer?: string | null;
    linkUrl?: string | null;
    ackTarget?: TelegramAckTarget;
  }): Promise<TelegramSendResult>;
  testConnection(): Promise<{
    connected: boolean;
    mode: "mock" | "live";
    botUsername?: string;
    error?: string;
  }>;
}

class MockTelegramTransport implements TelegramTransport {
  async sendMessage(params: {
    chatId: string;
    htmlText: string;
    audioUrl?: string | null;
    audioTitle?: string | null;
    audioPerformer?: string | null;
    linkUrl?: string | null;
    ackTarget?: TelegramAckTarget;
  }): Promise<TelegramSendResult> {
    const resolvedAudio = await resolveAudioForTelegram(params.audioUrl).catch(() => null);
    logger.info("[MOCK TELEGRAM] Dispatched message", {
      chatId: params.chatId,
      length: params.htmlText.length,
      hasAudio: Boolean(params.audioUrl),
      audioSource: resolvedAudio?.type ?? null,
      audioTitle: params.audioTitle ?? null,
      audioPerformer: params.audioPerformer ?? null,
      hasLink: Boolean(params.linkUrl),
      ackTarget: params.ackTarget ?? null,
    });
    return {
      ok: true,
      messageId: `mock-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      mode: "mock",
    };
  }

  async testConnection() {
    return {
      connected: true,
      mode: "mock" as const,
      botUsername: "DailyNoorMockBot",
    };
  }
}

class LiveTelegramTransport implements TelegramTransport {
  private bot: Bot;

  constructor(token: string) {
    this.bot = new Bot(token);
  }

  async sendMessage(params: {
    chatId: string;
    htmlText: string;
    audioUrl?: string | null;
    audioTitle?: string | null;
    audioPerformer?: string | null;
    linkUrl?: string | null;
    ackTarget?: TelegramAckTarget;
  }): Promise<TelegramSendResult> {
    try {
      const baseText = params.htmlText.trim();
      const fullText = params.linkUrl
        ? baseText
          ? `${baseText}\n\n🔗 ${params.linkUrl}`
          : `🔗 ${params.linkUrl}`
        : baseText;

      const replyMarkup = params.ackTarget
        ? new InlineKeyboard().text(
            "🤲 Ameen / Read",
            `ack:${params.ackTarget.type === "broadcast" ? "b" : "o"}:${params.ackTarget.id}`
          )
        : undefined;

      const audioInput = await resolveGrammyAudioInput(params.audioUrl);
      let lastMsgId: string | undefined;

      if (audioInput) {

        // Telegram sendAudio supports captions up to 1024 characters
        const canAttachCaption = fullText.length > 0 && fullText.length <= 1024;
        if (!canAttachCaption && fullText.length > 0) {
          const chunks = splitTelegramMessage(fullText, 4096);
          for (const chunk of chunks) {
            const sentText = await this.bot.api.sendMessage(params.chatId, chunk, {
              parse_mode: "HTML",
              link_preview_options: { is_disabled: !params.linkUrl },
            });
            lastMsgId = String(sentText.message_id);
          }
        }

        const sentAudio = await this.bot.api.sendAudio(params.chatId, audioInput, {
          ...(canAttachCaption ? { caption: fullText, parse_mode: "HTML" as const } : {}),
          ...(params.audioTitle ? { title: params.audioTitle } : {}),
          ...(params.audioPerformer ? { performer: params.audioPerformer } : {}),
          ...(replyMarkup ? { reply_markup: replyMarkup } : {}),
        });
        lastMsgId = String(sentAudio.message_id);
      } else if (fullText.length > 0) {
        const chunks = splitTelegramMessage(fullText, 4096);
        for (let idx = 0; idx < chunks.length; idx++) {
          const chunk = chunks[idx]!;
          const isLast = idx === chunks.length - 1;
          const sent = await this.bot.api.sendMessage(params.chatId, chunk, {
            parse_mode: "HTML",
            link_preview_options: { is_disabled: !params.linkUrl },
            ...(isLast && replyMarkup ? { reply_markup: replyMarkup } : {}),
          });
          lastMsgId = String(sent.message_id);
        }
      }

      return {
        ok: true,
        messageId: lastMsgId,
        mode: "live",
      };
    } catch (err) {
      if (err instanceof GrammyError) {
        const desc = err.description || err.message;
        const isBlocked =
          err.error_code === 403 ||
          /bot was blocked|user is deactivated|chat not found/i.test(desc);
        const retryAfter = err.parameters?.retry_after;
        const isTransient = err.error_code === 429 || err.error_code >= 500;

        return {
          ok: false,
          mode: "live",
          errorCode: String(err.error_code),
          errorMessage: desc,
          retryAfterSeconds: retryAfter,
          isBlockedOrDeactivated: isBlocked,
          isTransient,
        };
      }

      return {
        ok: false,
        mode: "live",
        errorCode: "NETWORK_ERROR",
        errorMessage: err instanceof Error ? err.message : "Telegram send error",
        isTransient: true,
      };
    }
  }

  async testConnection() {
    try {
      const me = await this.bot.api.getMe();
      return {
        connected: true,
        mode: "live" as const,
        botUsername: me.username,
      };
    } catch (err) {
      return {
        connected: false,
        mode: "live" as const,
        error: err instanceof Error ? err.message : "Failed to connect to Telegram API",
      };
    }
  }
}

export function getTelegramTransport(): TelegramTransport {
  const env = getEnv();
  if (isTelegramLiveEnabled()) {
    return new LiveTelegramTransport(env.TELEGRAM_BOT_TOKEN);
  }
  return new MockTelegramTransport();
}

export async function handleBotStartCommand(input: {
  chatId: string;
  username?: string | null;
  firstName?: string | null;
}): Promise<string> {
  await upsertTelegramSubscriber({
    telegramChatId: input.chatId,
    username: input.username,
    firstName: input.firstName,
  });

  const settings = await prisma.appSettings.findUnique({ where: { id: "default" } });
  return (
    settings?.welcomeMessage ??
    "Assalamu Alaikum! Welcome to Daily Noor. You are now subscribed to daily Islamic reminders. Send /stop anytime to unsubscribe."
  );
}

export async function handleBotStopCommand(chatId: string): Promise<string> {
  await deactivateTelegramSubscriber(chatId);
  const settings = await prisma.appSettings.findUnique({ where: { id: "default" } });
  return (
    settings?.unsubscribeMessage ??
    "You have been unsubscribed from Daily Noor reminders. Send /start anytime to rejoin."
  );
}

export function getBotHelpMessage(): string {
  return [
    "🌙 <b>Daily Noor Bot</b>",
    "",
    "Available commands:",
    "/start — Subscribe to Daily Noor reminders",
    "/surahs — Browse & play saved Surahs",
    "/stop — Unsubscribe from reminders",
    "/help — Show this help message",
    "",
    `You can also tap <b>${SURAH_MENU_BUTTON_LABEL}</b> on the bottom menu anytime.`,
  ].join("\n");
}

export function buildMainMenuKeyboard(): Keyboard {
  return new Keyboard().text(SURAH_MENU_BUTTON_LABEL).resized().persistent();
}

export async function listSavedSurahAudioPage(page = 0, pageSize = 8) {
  const safePage = Math.max(0, page);
  const where = {
    status: ContentStatus.APPROVED,
    category: { in: [AudioCategory.SURAH, AudioCategory.TILAWAT] },
  };

  const [items, total] = await Promise.all([
    prisma.audioAsset.findMany({
      where,
      orderBy: [{ surahNumber: "asc" }, { title: "asc" }],
      skip: safePage * pageSize,
      take: pageSize,
      select: {
        id: true,
        title: true,
        performer: true,
        surahNumber: true,
        storageProvider: true,
      },
    }),
    prisma.audioAsset.count({ where }),
  ]);

  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  return { items, total, page: safePage, totalPages };
}

export function buildSurahListKeyboard(
  items: Array<{ id: string; title: string; surahNumber: number | null; performer: string | null }>,
  page: number,
  totalPages: number
): InlineKeyboard {
  const kb = new InlineKeyboard();
  for (const item of items) {
    const prefix = item.surahNumber ? `${item.surahNumber}. ` : "🎧 ";
    const reciter = item.performer ? ` — ${item.performer}` : "";
    const label = `${prefix}${item.title}${reciter}`.slice(0, 60);
    kb.text(label, `surah:send:${item.id}`).row();
  }

  if (totalPages > 1) {
    if (page > 0) {
      kb.text("⬅️ Prev", `surah:list:${page - 1}`);
    }
    if (page + 1 < totalPages) {
      kb.text("Next ➡️", `surah:list:${page + 1}`);
    }
    kb.row();
  }

  return kb;
}

export async function handleAmeenAckCallback(input: {
  kind: "b" | "o";
  targetId: string;
  chatId: string;
}): Promise<{ recorded: boolean; alreadyRecorded: boolean }> {
  const ackKey = `${input.kind}:${input.targetId}:chat:${input.chatId}`;

  return prisma.$transaction(async (tx) => {
    const existing = await tx.messageAcknowledgment.findUnique({ where: { ackKey } });
    if (existing) {
      return { recorded: false, alreadyRecorded: true };
    }

    const subscriber = await tx.subscriber.findUnique({
      where: { telegramChatId: input.chatId },
      select: { id: true },
    });

    if (input.kind === "b") {
      const bcast = await tx.broadcast.findUnique({
        where: { id: input.targetId },
        select: { id: true },
      });
      if (!bcast) return { recorded: false, alreadyRecorded: false };

      await tx.messageAcknowledgment.create({
        data: {
          ackKey,
          broadcastId: bcast.id,
          subscriberId: subscriber?.id ?? null,
          telegramChatId: input.chatId,
        },
      });
      await tx.broadcast.update({
        where: { id: bcast.id },
        data: { readCount: { increment: 1 } },
      });
      return { recorded: true, alreadyRecorded: false };
    }

    const occ = await tx.eventOccurrence.findUnique({
      where: { id: input.targetId },
      select: { id: true },
    });
    if (!occ) return { recorded: false, alreadyRecorded: false };

    await tx.messageAcknowledgment.create({
      data: {
        ackKey,
        occurrenceId: occ.id,
        subscriberId: subscriber?.id ?? null,
        telegramChatId: input.chatId,
      },
    });
    await tx.eventOccurrence.update({
      where: { id: occ.id },
      data: { readCount: { increment: 1 } },
    });
    return { recorded: true, alreadyRecorded: false };
  });
}

export function createGrammyBotInstance(token: string): Bot {
  const bot = new Bot(token);

  bot.command("start", async (ctx) => {
    const chatId = String(ctx.chat.id);
    const replyText = await handleBotStartCommand({
      chatId,
      username: ctx.from?.username ?? null,
      firstName: ctx.from?.first_name ?? null,
    });
    await ctx.reply(replyText, { reply_markup: buildMainMenuKeyboard() });
  });

  bot.command("stop", async (ctx) => {
    const chatId = String(ctx.chat.id);
    const replyText = await handleBotStopCommand(chatId);
    await ctx.reply(replyText, { reply_markup: { remove_keyboard: true } });
  });

  bot.command("help", async (ctx) => {
    await ctx.reply(getBotHelpMessage(), {
      parse_mode: "HTML",
      reply_markup: buildMainMenuKeyboard(),
    });
  });

  const sendSurahListMessage = async (ctx: {
    reply: (text: string, opts?: Record<string, unknown>) => Promise<unknown>;
  }) => {
    const { items, total, page, totalPages } = await listSavedSurahAudioPage(0);
    if (items.length === 0) {
      await ctx.reply("No saved Surah audio is available yet. Please check back soon.");
      return;
    }
    await ctx.reply(
      `🎧 <b>Surah Audio Library</b> (${total} available)\nTap any Surah below to listen directly in chat:`,
      {
        parse_mode: "HTML",
        reply_markup: buildSurahListKeyboard(items, page, totalPages),
      }
    );
  };

  bot.command("surahs", async (ctx) => {
    await sendSurahListMessage(ctx);
  });

  bot.hears(SURAH_MENU_BUTTON_LABEL, async (ctx) => {
    await sendSurahListMessage(ctx);
  });

  bot.callbackQuery(/^surah:list:(\d+)$/, async (ctx) => {
    const targetPage = Number(ctx.match[1] ?? "0");
    const { items, total, page, totalPages } = await listSavedSurahAudioPage(targetPage);
    await ctx.answerCallbackQuery();
    if (items.length === 0) {
      return;
    }
    try {
      await ctx.editMessageText(
        `🎧 <b>Surah Audio Library</b> (${total} available · Page ${page + 1}/${totalPages})\nTap any Surah below to listen directly in chat:`,
        {
          parse_mode: "HTML",
          reply_markup: buildSurahListKeyboard(items, page, totalPages),
        }
      );
    } catch {
      // Ignore if message text/markup unchanged
    }
  });

  bot.callbackQuery(/^surah:send:([a-zA-Z0-9_-]+)$/, async (ctx) => {
    const assetId = ctx.match[1]!;
    const asset = await prisma.audioAsset.findUnique({ where: { id: assetId } });
    if (!asset || asset.status !== ContentStatus.APPROVED) {
      await ctx.answerCallbackQuery({ text: "This Surah audio is no longer available." });
      return;
    }

    await ctx.answerCallbackQuery({ text: `Sending ${asset.title}...` });
    try {
      const audioInput = await resolveGrammyAudioInput(asset.audioUrl);
      if (!audioInput) {
        await ctx.reply("Unable to load audio file right now.");
        return;
      }

      const captionParts = [`🎧 <b>${escapeTelegramHtml(asset.title)}</b>`];
      if (asset.performer) {
        captionParts.push(`Reciter: ${escapeTelegramHtml(asset.performer)}`);
      }
      if (asset.description) {
        captionParts.push(escapeTelegramHtml(asset.description));
      }

      await ctx.replyWithAudio(audioInput, {
        caption: captionParts.join("\n"),
        parse_mode: "HTML",
        title: asset.title,
        ...(asset.performer ? { performer: asset.performer } : {}),
      });

      await prisma.audioAsset.update({
        where: { id: asset.id },
        data: { lastDeliveredAt: new Date(), deliveryCount: { increment: 1 } },
      });
    } catch (err) {
      logger.error("Failed sending on-demand Surah audio", {
        assetId: asset.id,
        error: err instanceof Error ? err.message : String(err),
      });
      await ctx.reply("Sorry, could not send that audio file right now. Please try another Surah.");
    }
  });

  bot.callbackQuery(/^ack:(b|o):([a-zA-Z0-9_-]+)$/, async (ctx) => {
    const match = ctx.match;
    const kind = match[1] as "b" | "o";
    const targetId = match[2]!;
    const chatId = String(ctx.chat?.id ?? ctx.from.id);

    const res = await handleAmeenAckCallback({ kind, targetId, chatId });
    await ctx.answerCallbackQuery({
      text: res.alreadyRecorded ? "Already marked as read — Ameen!" : "Ameen! Marked as read.",
    });

    try {
      await ctx.editMessageReplyMarkup({
        reply_markup: new InlineKeyboard().text("🤲 Ameen ✓ (Read)", `ack:${kind}:${targetId}`),
      });
    } catch {
      // Ignore if markup is unchanged or message cannot be edited
    }
  });

  bot.catch((err) => {
    logger.error("grammY bot error", { error: err.error });
  });

  return bot;
}
