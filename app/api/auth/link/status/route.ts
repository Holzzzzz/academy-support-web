import type { NextRequest } from "next/server";
import { handleRouteError, ok } from "@/lib/server/http";
import { getLinkAuthStatus } from "@/lib/server/services/auth";
import { requireUser } from "@/lib/server/session";

export const runtime = "nodejs";

export async function GET(request: NextRequest) {
  try {
    const user = await requireUser(request);
    const token = request.nextUrl.searchParams.get("token");
    const result = await getLinkAuthStatus(token, user.id);
    return ok(result.data, 200, { "Cache-Control": "no-store" });
  } catch (error) {
    return handleRouteError(error);
  }
}
