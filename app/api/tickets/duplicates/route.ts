import type { NextRequest } from "next/server";
import { ApiError, badRequest } from "@/lib/server/errors";
import { handleRouteError, ok } from "@/lib/server/http";
import { repository } from "@/lib/server/db";
import { requireUser } from "@/lib/server/session";

export const runtime = "nodejs";

function parseId(value: string, field: string): number {
  if (!/^\d+$/.test(value)) throw badRequest(`Некорректный ${field}.`);
  const id = Number(value);
  if (!Number.isSafeInteger(id) || id <= 0) {
    throw badRequest(`Некорректный ${field}.`);
  }
  return id;
}

/**
 * Краткая информация об открытых заявках на выбранные ПК.
 * Описания, авторы и вложения других пользователей не раскрываются.
 */
export async function GET(request: NextRequest) {
  try {
    const user = await requireUser(request);
    const { searchParams } = request.nextUrl;
    const roomRaw = searchParams.get("room_id")?.trim();
    if (!roomRaw) throw badRequest("Укажите room_id.");
    const roomId = parseId(roomRaw, "room_id");
    const rawIds = [
      ...searchParams.getAll("workstation_ids"),
      ...searchParams.getAll("workstation_ids[]"),
    ]
      .flatMap((value) => value.split(","))
      .map((value) => value.trim())
      .filter(Boolean);
    if (rawIds.length === 0) {
      return ok({ duplicates: [] }, 200, { "Cache-Control": "no-store" });
    }
    if (rawIds.length > 100) throw badRequest("Слишком много выбранных ПК.");
    const workstationIds = [
      ...new Set(rawIds.map((value) => parseId(value, "workstation_ids"))),
    ];
    const room = await repository.getRoom(roomId);
    if (!room) {
      throw new ApiError(404, "ROOM_NOT_FOUND", "Аудитория не найдена.");
    }
    const allowed = new Set(room.workstations.map((station) => station.id));
    for (const workstationId of workstationIds) {
      if (!allowed.has(workstationId)) {
        throw new ApiError(
          400,
          "WORKSTATION_NOT_FOUND",
          `Компьютер #${workstationId} не относится к аудитории ${room.number}.`,
        );
      }
    }
    const duplicates = await repository.listOpenTicketDuplicates(
      roomId,
      workstationIds,
      user.id,
    );
    return ok({ duplicates }, 200, { "Cache-Control": "no-store" });
  } catch (error) {
    return handleRouteError(error);
  }
}
