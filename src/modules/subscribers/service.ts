import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";

export async function upsertTelegramSubscriber(input: {
  telegramChatId: string;
  username?: string | null;
  firstName?: string | null;
}) {
  const chatId = String(input.telegramChatId).trim();
  if (!chatId) {
    throw new Error("telegramChatId is required");
  }

  return prisma.subscriber.upsert({
    where: { telegramChatId: chatId },
    update: {
      isActive: true,
      unsubscribedAt: null,
      deactivatedByAdmin: false,
      blockedBot: false,
      ...(input.username !== undefined ? { username: input.username } : {}),
      ...(input.firstName !== undefined ? { firstName: input.firstName } : {}),
    },
    create: {
      telegramChatId: chatId,
      username: input.username ?? null,
      firstName: input.firstName ?? null,
      isActive: true,
    },
  });
}

export async function deactivateTelegramSubscriber(
  telegramChatId: string,
  options: { byAdmin?: boolean; blockedBot?: boolean } = {}
) {
  const chatId = String(telegramChatId).trim();
  const existing = await prisma.subscriber.findUnique({
    where: { telegramChatId: chatId },
  });
  if (!existing) return null;

  return prisma.subscriber.update({
    where: { telegramChatId: chatId },
    data: {
      isActive: false,
      unsubscribedAt: new Date(),
      ...(options.byAdmin ? { deactivatedByAdmin: true } : {}),
      ...(options.blockedBot ? { blockedBot: true } : {}),
    },
  });
}

export async function listSubscribers(params: {
  search?: string;
  status?: "active" | "inactive" | "all";
  page?: number;
  pageSize?: number;
}) {
  const page = Math.max(1, params.page ?? 1);
  const pageSize = Math.min(100, Math.max(1, params.pageSize ?? 20));

  const where: Prisma.SubscriberWhereInput = {
    ...(params.status === "active"
      ? { isActive: true }
      : params.status === "inactive"
        ? { isActive: false }
        : {}),
    ...(params.search
      ? {
          OR: [
            { telegramChatId: { contains: params.search, mode: "insensitive" } },
            { username: { contains: params.search, mode: "insensitive" } },
            { firstName: { contains: params.search, mode: "insensitive" } },
          ],
        }
      : {}),
  };

  const [items, total, totalCount, activeCount, inactiveCount] = await Promise.all([
    prisma.subscriber.findMany({
      where,
      orderBy: [{ subscribedAt: "desc" }],
      skip: (page - 1) * pageSize,
      take: pageSize,
    }),
    prisma.subscriber.count({ where }),
    prisma.subscriber.count(),
    prisma.subscriber.count({ where: { isActive: true } }),
    prisma.subscriber.count({ where: { isActive: false } }),
  ]);

  return {
    items,
    total,
    page,
    pageSize,
    totalPages: Math.ceil(total / pageSize),
    stats: {
      total: totalCount,
      active: activeCount,
      inactive: inactiveCount,
    },
  };
}

export function buildSubscribersCsv(
  rows: Array<{
    telegramChatId: string;
    username: string | null;
    firstName: string | null;
    isActive: boolean;
    subscribedAt: Date;
    lastDeliveredAt: Date | null;
    totalDelivered: number;
  }>
): string {
  const escape = (val: string | number | null | undefined) => {
    const str = String(val ?? "");
    return `"${str.replace(/"/g, '""')}"`;
  };

  const header = [
    "Telegram Chat ID",
    "Username",
    "First Name",
    "Status",
    "Subscribed At",
    "Last Delivered At",
    "Total Delivered",
  ].join(",");

  const lines = rows.map((r) =>
    [
      escape(r.telegramChatId),
      escape(r.username),
      escape(r.firstName),
      escape(r.isActive ? "Active" : "Inactive"),
      escape(r.subscribedAt.toISOString()),
      escape(r.lastDeliveredAt ? r.lastDeliveredAt.toISOString() : ""),
      escape(r.totalDelivered),
    ].join(",")
  );

  return [header, ...lines].join("\n");
}
