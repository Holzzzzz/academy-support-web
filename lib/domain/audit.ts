import type { AdminAuditAction } from "@/lib/types";

export const ADMIN_AUDIT_ACTION_LABELS: Record<AdminAuditAction, string> = {
  "settings.update": "Настройки",
  "user.role.update": "Смена роли",
  "profile.delete": "Удаление профиля",
  "ticket.status.update": "Статус заявки",
  "ticket.delete": "Удаление заявки",
  "room.create": "Новая аудитория",
  "room.update": "Аудитория",
  "room.delete": "Удаление аудитории",
  "workstation.create": "Новый ПК",
  "workstation.update": "Компьютер",
  "workstation.delete": "Удаление ПК",
  "workstation.layout.update": "Расстановка ПК",
};

export const ADMIN_AUDIT_ACTIONS = Object.keys(
  ADMIN_AUDIT_ACTION_LABELS,
) as AdminAuditAction[];
