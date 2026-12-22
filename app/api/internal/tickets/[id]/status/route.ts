import type { NextRequest } from "next/server";
import { ApiError, badRequest } from "@/lib/server/errors";
import { handleRouteError, ok, readJsonObject } from "@/lib/server/http";
import { repository } from "@/lib/server/db";
import { assertInternalApiKey } from "@/lib/server/session";
import { parseProviderStrict } from "@/lib/server/services/auth";
import { writeAudit } from "@/lib/server/services/audit";
import { parseTicketId, updateTicketStatus } from "@/lib/server/services/tickets";
import { TICKET_STATUS_META } from "@/lib/ticket-ui";

export const runtime = "nodejs";

/**
 * Опциональный эндпоинт из ТЗ для inline-кнопок ботов.
 * Защищён X-Internal-Api-Key; пользователь проверяется по admin_messenger_id.
 */
export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  try {
    assertInternalApiKey(request);
    const body = await readJsonObject(request);
    const provider = parseProviderStrict(body.provider);
    if (!provider) throw badRequest("Укажите provider: telegram или max.");
    if (body.status !== "in_progress" && body.status !== "resolved") {
      throw badRequest("status должен быть in_progress или resolved.");
    }
    if (
      typeof body.admin_messenger_id !== "string" ||
      !body.admin_messenger_id.trim()
    ) {
      throw badRequest("Укажите admin_messenger_id.");
    }
    const admin = await repository.findUserByMessengerId(
      provider,
      body.admin_messenger_id.trim(),
    );
    if (!admin || admin.role !== "admin") {
      throw new ApiError(403, "NOT_AN_ADMIN", "Пользователь не является администратором.");
    }
    const { id } = await context.params;
    const ticketId = parseTicketId(id);
    let comment: string | null = null;
    if (body.comment !== undefined && body.comment !== null) {
      if (typeof body.comment !== "string") {
        throw badRequest("comment должен быть строкой.");
      }
      comment = body.comment.trim() || null;
      if (comment && comment.length > 1000) {
        throw badRequest("Комментарий не должен превышать 1000 символов.");
      }
    }
    const result = await updateTicketStatus(ticketId, body.status, admin, comment);
    await writeAudit(
      admin,
      "ticket.status.update",
      "ticket",
      ticketId,
      `Заявка №${ticketId}: ${TICKET_STATUS_META[body.status].label}`,
      { room_id: result.ticket.room_id, comment },
    );
    return ok(
      {
        ticket_id: result.ticket_id,
        status: result.status,
        room_status_color: result.room_status_color,
        updated_at: result.updated_at,
      },
      200,
      { "Cache-Control": "no-store" },
    );
  } catch (error) {
    return handleRouteError(error);
  }
}
