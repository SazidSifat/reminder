import { NextRequest } from "next/server";
import { requireAdmin } from "@/modules/auth/require-admin";
import { apiOk, handleApiError } from "@/lib/api-response";
import { recommendDailyPackage } from "@/modules/perspective/service";

export async function GET(req: NextRequest) {
  try {
    await requireAdmin();
    const sp = req.nextUrl.searchParams;
    const date = sp.get("date") || undefined;
    const useAiParam = sp.get("useAi");
    const useAi = useAiParam === "true" ? true : useAiParam === "false" ? false : undefined;

    const recommendation = await recommendDailyPackage({
      gregorianDate: date,
      useAi,
    });

    return apiOk(recommendation);
  } catch (err) {
    return handleApiError(err);
  }
}
