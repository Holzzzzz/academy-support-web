import type { NextRequest } from "next/server";
import { handleRouteError, ok, readJsonObject } from "@/lib/server/http";
import { enforceRateLimit } from "@/lib/server/rate-limit";
import { initLinkAuth } from "@/lib/server/services/auth";
import { requireUser } from "@/lib/server/session";

export const runtime = "nodejs";

export async function POST(request: NextRequest) {
  try {
    const user = await requireUser(request);
    enforceRateLimit(`auth-link-init:${user.id}`, 5, 60_000);
    const body = await readJsonObject(request);
    const data = await initLinkAuth(user, body.provider);
    return ok(data, 200, { "Cache-Control": "no-store" });
  } catch (error) {
    return handleRouteError(error);
  }
}
