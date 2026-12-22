import type { NextRequest } from "next/server";
import { ApiError } from "@/lib/server/errors";
import { handleRouteError, ok, readJsonObject } from "@/lib/server/http";
import { repository } from "@/lib/server/db";
import { requireAdmin } from "@/lib/server/session";
import { writeAudit } from "@/lib/server/services/audit";
import {
  mergeWorkstationUpdate,
  parsePositiveId,
} from "@/lib/server/services/admin";

export const runtime = "nodejs";

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const admin = await requireAdmin(request);
    const { id } = await context.params;
    const workstationId = parsePositiveId(
      id,
      "WORKSTATION_NOT_FOUND",
      "Компьютер не найден.",
    );
    const current = await repository.getWorkstation(workstationId);
    if (!current) {
      throw new ApiError(404, "WORKSTATION_NOT_FOUND", "Компьютер не найден.");
    }
    const body = await readJsonObject(request);
    const workstation = await repository.updateWorkstation(
      workstationId,
      mergeWorkstationUpdate(current, body),
    );
    await writeAudit(
      admin,
      "workstation.update",
      "workstation",
      workstation.id,
      `Изменён ПК ${workstation.label}`,
      { room_id: workstation.room_id },
    );
    return ok(workstation, 200, { "Cache-Control": "no-store" });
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
    const workstationId = parsePositiveId(
      id,
      "WORKSTATION_NOT_FOUND",
      "Компьютер не найден.",
    );
    const current = await repository.getWorkstation(workstationId);
    const result = await repository.deleteWorkstation(workstationId);
    await writeAudit(
      admin,
      "workstation.delete",
      "workstation",
      workstationId,
      `Удалён ПК ${current?.label ?? `#${workstationId}`}`,
      current ? { room_id: current.room_id } : null,
    );
    return ok(result, 200, { "Cache-Control": "no-store" });
  } catch (error) {
    return handleRouteError(error);
  }
}
