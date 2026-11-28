import { NextRequest } from "next/server";
import { ContentStatus, ContentType } from "@prisma/client";
import { requireAdmin } from "@/modules/auth/require-admin";
import { apiCreated, apiOk, handleApiError } from "@/lib/api-response";
import { contentInputSchema, createContent, listContents } from "@/modules/content/service";

export async function GET(req: NextRequest) {
  try {
    await requireAdmin();
    const sp = req.nextUrl.searchParams;
    const search = sp.get("search") || undefined;
    const contentType = sp.get("contentType") as ContentType | null;
    const status = sp.get("status") as ContentStatus | null;
    const tagSlug = sp.get("tagSlug") || undefined;
    const page = Number(sp.get("page")) || 1;
    const pageSize = Number(sp.get("pageSize")) || 20;

    const result = await listContents({
      search,
      contentType: contentType || undefined,
      status: status || undefined,
      tagSlug,
      page,
      pageSize,
    });
    return apiOk(result);
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(req: NextRequest) {
  try {
    await requireAdmin();
    const body = await req.json();
    const parsed = contentInputSchema.parse(body);
    const created = await createContent(parsed);
    return apiCreated(created);
  } catch (err) {
    return handleApiError(err);
  }
}
