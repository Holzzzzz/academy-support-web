import type { NextRequest } from "next/server";
import { ApiError } from "@/lib/server/errors";
import { handleRouteError, ok, readJsonObject } from "@/lib/server/http";
import { repository } from "@/lib/server/db";
import { requireAdmin } from "@/lib/server/session";
import { writeAudit } from "@/lib/server/services/audit";
import {
  mergeRoomUpdate,
  parsePositiveId,
} from "@/lib/server/services/admin";

export const runtime = "nodejs";

/** Полная схема аудитории для админки, включая api_url ПК. */
export async function GET(
  request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  try {
    await requireAdmin(request);
    const { id } = await context.params;
    const roomId = parsePositiveId(id, "ROOM_NOT_FOUND", "Аудитория не найдена.");
    const room = await repository.getRoom(roomId);
    if (!room) throw new ApiError(404, "ROOM_NOT_FOUND", "Аудитория не найдена.");
    return ok(room, 200, { "Cache-Control": "no-store" });
  } catch (error) {
    return handleRouteError(error);
  }
}

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const admin = await requireAdmin(request);
    const { id } = await context.params;
    const roomId = parsePositiveId(id, "ROOM_NOT_FOUND", "Аудитория не найдена.");
    const current = await repository.getRoom(roomId);
    if (!current) throw new ApiError(404, "ROOM_NOT_FOUND", "Аудитория не найдена.");
    const body = await readJsonObject(request);
    const room = await repository.updateRoom(roomId, mergeRoomUpdate(current, body));
    await writeAudit(
      admin,
      "room.update",
      "room",
      room.id,
      `Изменена аудитория «${room.title}»`,
      { number: room.number },
    );
    return ok(room, 200, { "Cache-Control": "no-store" });
  } catch (error) {
    return handleRouteError(error);
  }
}

export async function DELETE(
  request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const admin = await requireAdmin(request);
    const { id } = await context.params;
    const roomId = parsePositiveId(id, "ROOM_NOT_FOUND", "Аудитория не найдена.");
    const current = await repository.getRoom(roomId);
    const result = await repository.deleteRoom(roomId);
    await writeAudit(
      admin,
      "room.delete",
      "room",
      roomId,
      `Удалена аудитория ${current ? `«${current.title}»` : `#${roomId}`}`,
      current ? { number: current.number } : null,
    );
    return ok(result, 200, { "Cache-Control": "no-store" });
  } catch (error) {
    return handleRouteError(error);
  }
}
