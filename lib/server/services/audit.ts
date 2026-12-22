import type {
  AdminAuditAction,
  AdminAuditEntityType,
  User,
} from "@/lib/types";
import { repository } from "@/lib/server/db";

function actorName(user: User): string {
  return (
    `${user.first_name} ${user.last_name}`.trim() ||
    user.username ||
    (user.role === "admin" ? "Администратор" : "Пользователь")
  );
}

/**
 * Запись в журнал действий. Ошибка аудита не должна отменять уже
 * выполненное действие; в PostgreSQL запись нужно делать в той же транзакции.
 */
export async function writeAudit(
  actor: User,
  action: AdminAuditAction,
  entityType: AdminAuditEntityType,
  entityId: number | null,
  summary: string,
  details: Record<string, unknown> | null = null,
): Promise<void> {
  try {
    await repository.recordAuditLog({
      actor_id: actor.id,
      actor_name: actorName(actor),
      actor_role: actor.role,
      action,
      entity_type: entityType,
      entity_id: entityId,
      summary,
      details,
    });
  } catch (error) {
    console.warn(
      "[audit] не удалось записать действие:",
      error instanceof Error ? error.message : "unknown",
    );
  }
}
