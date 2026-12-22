import type { NextRequest } from "next/server";
import { roleLabel } from "@/lib/domain/user";
import { ApiError } from "@/lib/server/errors";
import { handleRouteError, ok, readJsonObject } from "@/lib/server/http";
import { repository } from "@/lib/server/db";
import { requireAdmin } from "@/lib/server/session";
import { writeAudit } from "@/lib/server/services/audit";
import {
  parsePositiveId,
  parseUserRole,
} from "@/lib/server/services/admin";

export const runtime = "nodejs";

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const admin = await requireAdmin(request);
    const { id } = await context.params;
    const userId = parsePositiveId(id, "NOT_FOUND", "Пользователь не найден.");
    const before = await repository.getUserById(userId);
    if (!before) throw new ApiError(404, "NOT_FOUND", "Пользователь не найден.");
    const body = await readJsonObject(request);
    const user = await repository.updateUserRole(userId, parseUserRole(body.role));
    if (before.role !== user.role) {
      await writeAudit(
        admin,
        "user.role.update",
        "user",
        user.id,
        `Роль пользователя #${user.id}: ${roleLabel(before.role)} → ${roleLabel(user.role)}`,
        { before: before.role, after: user.role },
      );
    }
    return ok(user, 200, { "Cache-Control": "no-store" });
  } catch (error) {
    return handleRouteError(error);
  }
}
