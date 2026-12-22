import type { NextRequest } from "next/server";
import { handleRouteError, ok, readJsonObject } from "@/lib/server/http";
import { repository } from "@/lib/server/db";
import { requireAdmin } from "@/lib/server/session";
import { parseWorkstationCreate } from "@/lib/server/services/admin";
import { writeAudit } from "@/lib/server/services/audit";

export const runtime = "nodejs";

export async function POST(request: NextRequest) {
  try {
    const admin = await requireAdmin(request);
    const body = await readJsonObject(request);
    const input = parseWorkstationCreate(body);
    const workstation = await repository.createWorkstation(input.room_id, input);
    await writeAudit(
      admin,
      "workstation.create",
      "workstation",
      workstation.id,
      `Создан ПК ${workstation.label}`,
      { room_id: input.room_id },
    );
    return ok(workstation, 201, { "Cache-Control": "no-store" });
  } catch (error) {
    return handleRouteError(error);
  }
}
