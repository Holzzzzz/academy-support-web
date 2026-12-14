import { handleRouteError, ok } from "@/lib/server/http";

export const runtime = "nodejs";

export async function GET() {
  try {
    return ok({ status: "ok", service: "academy-support-web" });
  } catch (error) {
    return handleRouteError(error);
  }
}
