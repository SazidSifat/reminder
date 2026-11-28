import { NextRequest } from "next/server";
import { requireAdmin } from "@/modules/auth/require-admin";
import { apiOk, handleApiError } from "@/lib/api-response";
import { listSubscribers } from "@/modules/subscribers/service";

export async function GET(req: NextRequest) {
  try {
    await requireAdmin();
    const sp = req.nextUrl.searchParams;
    const search = sp.get("search") || undefined;
    const statusParam = sp.get("status");
    const status =
      statusParam === "active" || statusParam === "inactive" ? statusParam : "all";
    const page = Number(sp.get("page")) || 1;
    const pageSize = Number(sp.get("pageSize")) || 20;

    const result = await listSubscribers({ search, status, page, pageSize });
    return apiOk(result);
  } catch (err) {
    return handleApiError(err);
  }
}
