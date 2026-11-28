import { NextRequest } from "next/server";
import { BroadcastStatus } from "@prisma/client";
import { requireAdmin } from "@/modules/auth/require-admin";
import { apiCreated, apiOk, handleApiError } from "@/lib/api-response";
import {
  createAndMaybeQueueBroadcast,
  createBroadcastSchema,
  listBroadcasts,
} from "@/modules/broadcasts/service";
import { prisma } from "@/lib/prisma";

export async function GET(req: NextRequest) {
  try {
    await requireAdmin();
    const sp = req.nextUrl.searchParams;
    const page = Number(sp.get("page")) || 1;
    const pageSize = Number(sp.get("pageSize")) || 20;
    const status = sp.get("status") as BroadcastStatus | null;

    const [result, activeSubscriberCount] = await Promise.all([
      listBroadcasts({ page, pageSize, status: status || undefined }),
      prisma.subscriber.count({ where: { isActive: true } }),
    ]);

    return apiOk({ ...result, activeSubscriberCount });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(req: NextRequest) {
  try {
    await requireAdmin();
    const body = await req.json();
    const parsed = createBroadcastSchema.parse(body);
    const created = await createAndMaybeQueueBroadcast(parsed);
    return apiCreated(created);
  } catch (err) {
    return handleApiError(err);
  }
}
