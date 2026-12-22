import type { NextRequest } from "next/server";
import { clientIp } from "@/lib/server/client-ip";
import { handleRouteError, ok, readJsonObject } from "@/lib/server/http";
import { enforceRateLimit } from "@/lib/server/rate-limit";
import { initAuth } from "@/lib/server/services/auth";

export const runtime = "nodejs";

export async function POST(request: NextRequest) {
  try {
    const ip = clientIp(request);
    enforceRateLimit(
      `auth-init:${ip}`,
      ip === "unknown" ? 120 : 12,
      60_000,
    );
    const body = await readJsonObject(request);
    const data = await initAuth(body.provider ?? "telegram", {
      replaceToken: body.replace_token,
    });
    return ok(data, 200, { "Cache-Control": "no-store" });
  } catch (error) {
    return handleRouteError(error);
  }
}
