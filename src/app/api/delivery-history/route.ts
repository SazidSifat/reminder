import { NextRequest } from "next/server";
import { DeliveryStatus, Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { requireAdmin } from "@/modules/auth/require-admin";
import { apiOk, handleApiError } from "@/lib/api-response";

export async function GET(req: NextRequest) {
  try {
    await requireAdmin();
    const sp = req.nextUrl.searchParams;
    const status = sp.get("status") as DeliveryStatus | null;
    const search = sp.get("search")?.trim();
    const page = Math.max(1, Number(sp.get("page")) || 1);
    const pageSize = Math.min(100, Math.max(1, Number(sp.get("pageSize")) || 25));

    const where: Prisma.DeliveryLogWhereInput = {
      ...(status ? { status } : {}),
      ...(search
        ? {
            OR: [
              { telegramChatId: { contains: search, mode: "insensitive" } },
              { errorMessage: { contains: search, mode: "insensitive" } },
              { subscriber: { username: { contains: search, mode: "insensitive" } } },
            ],
          }
        : {}),
    };

    const [items, total, pendingJobs] = await Promise.all([
      prisma.deliveryLog.findMany({
        where,
        include: {
          subscriber: { select: { telegramChatId: true, username: true, firstName: true } },
          occurrence: { include: { event: { select: { name: true } }, schedule: { select: { name: true } } } },
          broadcast: { select: { id: true, title: true } },
          content: { select: { id: true, title: true } },
        },
        orderBy: { deliveredAt: "desc" },
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
      prisma.deliveryLog.count({ where }),
      prisma.messageJob.findMany({
        where: { status: { in: ["PENDING", "PROCESSING", "FAILED"] } },
        take: 25,
        orderBy: { updatedAt: "desc" },
        select: {
          id: true,
          telegramChatId: true,
          status: true,
          attempts: true,
          maxAttempts: true,
          scheduledFor: true,
          nextRetryAt: true,
          lastError: true,
        },
      }),
    ]);

    return apiOk({
      items,
      total,
      page,
      pageSize,
      totalPages: Math.ceil(total / pageSize),
      queueJobs: pendingJobs,
    });
  } catch (err) {
    return handleApiError(err);
  }
}
