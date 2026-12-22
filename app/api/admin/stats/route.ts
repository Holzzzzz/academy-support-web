import type { NextRequest } from "next/server";
import { ApiError, badRequest } from "@/lib/server/errors";
import { handleRouteError, ok } from "@/lib/server/http";
import { repository } from "@/lib/server/db";
import { requireAdmin } from "@/lib/server/session";
import { parseStatsDays } from "@/lib/server/services/admin";

export const runtime = "nodejs";

export async function GET(request: NextRequest) {
  try {
    await requireAdmin(request);
    const days = parseStatsDays(request.nextUrl.searchParams.get("days"));
    const rawRoom = request.nextUrl.searchParams.get("room_id");
    let roomId: number | null = null;
    if (rawRoom) {
      if (!/^\d+$/.test(rawRoom)) throw badRequest("Некорректный room_id.");
      roomId = Number(rawRoom);
      if (!Number.isSafeInteger(roomId) || roomId <= 0) {
        throw badRequest("Некорректный room_id.");
      }
      const room = await repository.getRoom(roomId);
      if (!room) throw new ApiError(404, "ROOM_NOT_FOUND", "Аудитория не найдена.");
    }
    const stats = await repository.getAdminStats(days, roomId);
    return ok(stats, 200, { "Cache-Control": "no-store" });
  } catch (error) {
    return handleRouteError(error);
  }
}
