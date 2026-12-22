import type { NextRequest } from "next/server";
import { ApiError, forbidden } from "@/lib/server/errors";
import { handleRouteError, ok, readJsonObject } from "@/lib/server/http";
import { repository } from "@/lib/server/db";
import { writeAudit } from "@/lib/server/services/audit";
import {
  deleteTicket,
  parseTicketId,
  updateTicketStatus,
} from "@/lib/server/services/tickets";
import { requireAdmin, requireUser } from "@/lib/server/session";
import { TICKET_STATUS_META } from "@/lib/ticket-ui";

export const runtime = "nodejs";

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const user = await requireUser(request);
    const { id } = await context.params;
    const ticketId = parseTicketId(id);
    const ticket = await repository.getTicket(ticketId);
    if (!ticket) {
      throw new ApiError(404, "TICKET_NOT_FOUND", "Заявка не найдена.");
    }
    if (user.role !== "admin" && ticket.author_id !== user.id) {
      throw forbidden("Нет доступа к этой заявке.");
    }
    return ok(ticket, 200, { "Cache-Control": "no-store" });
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
    const ticketId = parseTicketId(id);
    const body = await readJsonObject(request);
    const result = await updateTicketStatus(
      ticketId,
      body.status,
      admin,
      body.comment,
    );
    const event = result.ticket.events.at(-1);
    const fromLabel = event?.from_status
      ? TICKET_STATUS_META[event.from_status].label
      : null;
    const toLabel = TICKET_STATUS_META[result.status].label;
    await writeAudit(
      admin,
      "ticket.status.update",
      "ticket",
      ticketId,
      fromLabel
        ? `Заявка №${ticketId}: ${fromLabel} → ${toLabel}`
        : `Заявка №${ticketId}: статус «${toLabel}»`,
      {
        room_id: result.ticket.room_id,
        from_status: event?.from_status ?? null,
        to_status: result.status,
        comment: event?.comment ?? null,
      },
    );
    return ok(result, 200, { "Cache-Control": "no-store" });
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
    const ticketId = parseTicketId(id);
    const result = await deleteTicket(ticketId);
    await writeAudit(
      admin,
      "ticket.delete",
      "ticket",
      ticketId,
      `Удалена заявка №${ticketId}`,
      {
        room_id: result.room_id,
        deleted_attachments: result.deleted_attachments.length,
      },
    );
    return ok(result, 200, { "Cache-Control": "no-store" });
  } catch (error) {
    return handleRouteError(error);
  }
}
