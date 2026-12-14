import type {
  RoomColor,
  TicketPriority,
  WorkstationStatus,
} from "@/lib/types";

/** С порога в 3 неисправных ПК аудитория становится красной (по ТЗ). */
export const ROOM_RED_WORKSTATION_THRESHOLD = 3;

export interface RoomColorInput {
  has_open_tickets: boolean;
  has_critical_open_ticket: boolean;
  affected_workstations: number;
}

/**
 * Единая бизнес-правила цвета аудитории:
 *   зелёный  — открытых заявок нет;
 *   жёлтый   — есть открытые заявки, но меньше 3 затронутых ПК и нет critical;
 *   красный  — critical-заявка или 3+ ПК с открытыми заявками.
 */
export function deriveRoomColor(input: RoomColorInput): RoomColor {
  if (!input.has_open_tickets) return "green";
  if (
    input.has_critical_open_ticket ||
    input.affected_workstations >= ROOM_RED_WORKSTATION_THRESHOLD
  ) {
    return "red";
  }
  return "yellow";
}

/**
 * Статус ПК вычисляется из открытых заявок:
 *   critical → broken, любая открытая → warning, иначе ok.
 */
export function deriveWorkstationStatus(
  openTicketPriorities: TicketPriority[],
): WorkstationStatus {
  if (openTicketPriorities.length === 0) return "ok";
  if (openTicketPriorities.includes("critical")) return "broken";
  return "warning";
}

export function isTicketOpen(status: string): boolean {
  return status === "new" || status === "in_progress";
}

export function roomColorLabel(color: RoomColor): string {
  switch (color) {
    case "green":
      return "Всё исправно";
    case "yellow":
      return "Есть заявки";
    case "red":
      return "Нужна помощь";
  }
}

export function workstationsWord(count: number): string {
  const mod10 = count % 10;
  const mod100 = count % 100;
  if (mod10 === 1 && mod100 !== 11) return "ПК";
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return "ПК";
  return "ПК";
}
