import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAdmin } from "@/modules/auth/require-admin";
import { handleApiError } from "@/lib/api-response";
import { buildSubscribersCsv } from "@/modules/subscribers/service";

export async function GET() {
  try {
    await requireAdmin();
    const rows = await prisma.subscriber.findMany({
      orderBy: { subscribedAt: "desc" },
      select: {
        telegramChatId: true,
        username: true,
        firstName: true,
        isActive: true,
        subscribedAt: true,
        lastDeliveredAt: true,
        totalDelivered: true,
      },
    });
    const csv = buildSubscribersCsv(rows);
    return new NextResponse(csv, {
      status: 200,
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="daily-noor-subscribers.csv"`,
      },
    });
  } catch (err) {
    return handleApiError(err);
  }
}
