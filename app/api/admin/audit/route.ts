import type { NextRequest } from "next/server";
import { ADMIN_AUDIT_ACTIONS } from "@/lib/domain/audit";
import { badRequest } from "@/lib/server/errors";
import { handleRouteError, ok } from "@/lib/server/http";
import { repository } from "@/lib/server/db";
import { requireAdmin } from "@/lib/server/session";
import type { AdminAuditAction, AdminAuditFilters } from "@/lib/types";

export const runtime = "nodejs";

function parseDateFilter(value: string | null, name: string): string | undefined {
  if (!value) return undefined;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    throw badRequest(`${name} должен быть датой YYYY-MM-DD.`);
  }
  const parsed = new Date(`${value}T00:00:00.000Z`);
  if (Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== value) {
    throw badRequest(`${name} должен быть корректной датой.`);
  }
  return value;
}

export async function GET(request: NextRequest) {
  try {
    await requireAdmin(request);
    const raw = request.nextUrl.searchParams.get("limit");
    let limit = 100;
    if (raw) {
      if (!/^\d+$/.test(raw)) throw badRequest("limit должен быть целым числом.");
      limit = Number(raw);
      if (!Number.isSafeInteger(limit) || limit < 1 || limit > 500) {
        throw badRequest("limit должен быть от 1 до 500.");
      }
    }
    const searchParams = request.nextUrl.searchParams;
    const rawAction = searchParams.get("action");
    let action: AdminAuditAction | undefined;
    if (rawAction) {
      if (!ADMIN_AUDIT_ACTIONS.includes(rawAction as AdminAuditAction)) {
        throw badRequest("Неизвестное действие.");
      }
      action = rawAction as AdminAuditAction;
    }
    const rawActor = searchParams.get("actor_id");
    let actorId: number | undefined;
    if (rawActor) {
      if (!/^\d+$/.test(rawActor)) throw badRequest("Некорректный actor_id.");
      actorId = Number(rawActor);
      if (!Number.isSafeInteger(actorId) || actorId <= 0) {
        throw badRequest("Некорректный actor_id.");
      }
    }
    const from = parseDateFilter(searchParams.get("from"), "from");
    const to = parseDateFilter(searchParams.get("to"), "to");
    if (from && to && from > to) throw badRequest("from не может быть позже to.");
    const rawQuery = searchParams.get("query")?.trim();
    if (rawQuery && rawQuery.length > 100) {
      throw badRequest("query не должен превышать 100 символов.");
    }
    const filters: AdminAuditFilters = {
      action,
      actor_id: actorId,
      from,
      to,
      query: rawQuery || undefined,
    };
    const entries = await repository.listAuditLogs(limit, filters);
    return ok({ entries }, 200, { "Cache-Control": "no-store" });
  } catch (error) {
    return handleRouteError(error);
  }
}
