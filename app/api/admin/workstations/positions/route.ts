import type { NextRequest } from "next/server";
import { handleRouteError, ok, readJsonObject } from "@/lib/server/http";
import { repository } from "@/lib/server/db";
import { requireAdmin } from "@/lib/server/session";
import { parseWorkstationLayoutUpdates } from "@/lib/server/services/admin";
import { writeAudit } from "@/lib/server/services/audit";

export const runtime = "nodejs";

/**
 * Пакетное сохранение расстановки ПК (drag’n’drop) и подписей из админки.
 * Тело: { updates: [{ id, pos_x?, pos_y?, label? }] }.
 * Обычный PATCH /api/admin/workstations/:id остаётся для одиночных правок.
 */
export async function PATCH(request: NextRequest) {
  try {
    const admin = await requireAdmin(request);
    const body = await readJsonObject(request);
    const updates = parseWorkstationLayoutUpdates(body);
    const workstations = await repository.updateWorkstationLayout(updates);
    await writeAudit(
      admin,
      "workstation.layout.update",
      "workstation",
      null,
      `Сохранена расстановка ПК: ${updates.length}`,
      { ids: updates.map((update) => update.id) },
    );
    return ok({ workstations }, 200, { "Cache-Control": "no-store" });
  } catch (error) {
    return handleRouteError(error);
  }
}
