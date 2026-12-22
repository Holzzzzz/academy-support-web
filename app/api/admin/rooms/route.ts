import type { NextRequest } from "next/server";
import { handleRouteError, ok, readJsonObject } from "@/lib/server/http";
import { repository } from "@/lib/server/db";
import { requireAdmin } from "@/lib/server/session";
import { parseRoomCreate } from "@/lib/server/services/admin";
import { writeAudit } from "@/lib/server/services/audit";

export const runtime = "nodejs";

export async function POST(request: NextRequest) {
  try {
    const admin = await requireAdmin(request);
    const body = await readJsonObject(request);
    const room = await repository.createRoom(parseRoomCreate(body));
    await writeAudit(
      admin,
      "room.create",
      "room",
      room.id,
      `Создана аудитория «${room.title}»`,
      { number: room.number },
    );
    return ok(room, 201, { "Cache-Control": "no-store" });
  } catch (error) {
    return handleRouteError(error);
  }
}
