import { NextRequest } from "next/server";
import { requireAdmin } from "@/modules/auth/require-admin";
import { apiOk, handleApiError } from "@/lib/api-response";
import { cancelBroadcast } from "@/modules/broadcasts/service";
import { prisma } from "@/lib/prisma";

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    await requireAdmin();
    const { id } = await context.params;
    const broadcast = await prisma.broadcast.findUnique({
      where: { id },
      include: {
        content: { select: { id: true, title: true } },
        deliveryLogs: {
          orderBy: { deliveredAt: "desc" },
          take: 100,
          include: {
            subscriber: { select: { telegramChatId: true, username: true, firstName: true } },
          },
        },
        acknowledgments: {
          orderBy: { createdAt: "desc" },
          take: 100,
          include: {
            subscriber: { select: { telegramChatId: true, username: true, firstName: true } },
          },
        },
      },
    });
    if (!broadcast) throw new Error("NOT_FOUND");
    return apiOk(broadcast);
  } catch (err) {
    return handleApiError(err);
  }
}

export async function PATCH(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    await requireAdmin();
    const { id } = await context.params;
    const updated = await cancelBroadcast(id);
    return apiOk(updated);
  } catch (err) {
    return handleApiError(err);
  }
}
