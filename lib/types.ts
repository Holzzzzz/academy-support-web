/**
 * Доменные типы, общие для сервера и клиента.
 * Имена полей намеренно совпадают с таблицами из ТЗ (snake_case),
 * чтобы API и будущий PostgreSQL-репозиторий говорили на одном языке.
 */

export type Provider = "telegram" | "max";
export type UserRole = "student" | "teacher" | "admin";
export type RoomColor = "green" | "yellow" | "red";
export type WorkstationStatus = "ok" | "warning" | "broken";
export type TicketStatus = "new" | "in_progress" | "resolved";
export type TicketPriority = "normal" | "critical";
export type AttachmentType = "image" | "video";

export interface SvgCoords {
  /** Координаты в процентах от ширины/высоты схемы (0–100). */
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface User {
  id: number;
  first_name: string;
  last_name: string;
  role: UserRole;
  group_name: string | null;
  telegram_id: string | null;
  max_id: string | null;
  username: string | null;
  created_at: string;
}

/** Безопасное представление пользователя для браузера. */
export interface SessionUser {
  id: number;
  first_name: string;
  last_name: string;
  role: UserRole;
  group_name: string | null;
  username: string | null;
  display_name: string;
  initials: string;
  is_profile_complete: boolean;
  created_at: string;
}

export interface DiskSpec {
  drive: string;
  model: string;
  capacity_gb: number;
  free_gb: number;
}

export interface WorkstationSpecs {
  os: string;
  cpu: string;
  ram_gb: number;
  disks: DiskSpec[];
  monitor: string;
  software: string[];
  notes?: string;
}

export interface Workstation {
  id: number;
  room_id: number;
  label: string;
  pos_x: number;
  pos_y: number;
  status: WorkstationStatus;
  qr_token: string;
  specs: WorkstationSpecs;
}

export interface RoomSummary {
  id: number;
  number: string;
  floor: number;
  svg_coords: SvgCoords;
  status_color: RoomColor;
  open_tickets_count: number;
  affected_workstations_count: number;
  total_workstations: number;
}

export interface RoomDetail extends RoomSummary {
  workstations: Workstation[];
}

export interface RoomsMeta {
  total: number;
  green: number;
  yellow: number;
  red: number;
  open_tickets: number;
}

export interface RoomsResponseData {
  rooms: RoomSummary[];
  meta: RoomsMeta;
}

export interface TicketAuthor {
  id: number;
  first_name: string;
  last_name: string;
  role: UserRole;
  group_name: string | null;
  username: string | null;
}

export interface TicketWorkstation {
  id: number;
  label: string;
  pos_x: number;
  pos_y: number;
  status: WorkstationStatus;
}

export interface Attachment {
  id: number;
  file_url: string;
  file_type: AttachmentType;
  file_name: string;
  mime_type: string;
  size_bytes: number;
}

export interface Ticket {
  id: number;
  author_id: number;
  room_id: number;
  description: string;
  status: TicketStatus;
  priority: TicketPriority;
  ai_summary: string | null;
  ai_advice_shown: boolean;
  created_at: string;
  updated_at: string;
  author: TicketAuthor;
  room: {
    id: number;
    number: string;
    floor: number;
  };
  workstations: TicketWorkstation[];
  attachments: Attachment[];
}

export interface TicketStats {
  total: number;
  new: number;
  in_progress: number;
  resolved: number;
  prevented: number;
}

export interface TicketsResponseData {
  tickets: Ticket[];
  meta: TicketStats;
}

/** Ответ Qwen / AI-заглушки. Строго по контракту из ТЗ. */
export interface AiTicketDraft {
  summary: string;
  priority: TicketPriority;
}

export interface AiAnalysis {
  action: "self_fix" | "create_ticket";
  advice_title: string;
  advice_steps: string[];
  formatted_ticket: AiTicketDraft;
}

export interface TicketStatusUpdate {
  ticket_id: number;
  status: TicketStatus;
  room_status_color: RoomColor;
  updated_at: string;
  workstations: Array<{ id: number; status: WorkstationStatus }>;
  ticket: Ticket;
}

export interface TicketCreateResult {
  ticket: Ticket;
  room_status_color: RoomColor;
}

export interface PreventedTicketRecord {
  id: number;
  author_id: number;
  room_id: number;
  workstation_ids: number[];
  ai_summary: string | null;
  created_at: string;
}

/** Внутреннее представление auth_token (используется только сервером). */
export interface AuthTokenRecordBase {
  token: string;
  code: string;
  user_id: number | null;
  provider: Provider;
  status: "pending" | "confirmed";
  expires_at: string;
  created_at: string;
  confirmed_at: string | null;
}

/** Ответы авторизации. */
export interface AuthInitData {
  token: string;
  code: string;
  provider: Provider;
  expires_at: string;
  expires_in: number;
  deep_link: string | null;
  mock_auth_enabled: boolean;
}

export interface AuthStatusData {
  status: "pending" | "confirmed" | "expired";
  user?: SessionUser;
}

export type ApiErrorCode =
  | "VALIDATION_ERROR"
  | "UNAUTHORIZED"
  | "FORBIDDEN"
  | "NOT_FOUND"
  | "INVALID_API_KEY"
  | "TOKEN_INVALID"
  | "TOKEN_EXPIRED"
  | "TOKEN_ALREADY_USED"
  | "PROVIDER_MISMATCH"
  | "ROOM_NOT_FOUND"
  | "WORKSTATION_NOT_FOUND"
  | "QR_NOT_FOUND"
  | "TICKET_NOT_FOUND"
  | "NOT_AN_ADMIN"
  | "UNSUPPORTED_MEDIA_TYPE"
  | "FILE_TYPE_NOT_ALLOWED"
  | "FILE_TOO_LARGE"
  | "TOO_MANY_FILES"
  | "AI_UNAVAILABLE"
  | "RATE_LIMITED"
  | "CONFIG_ERROR"
  | "INTERNAL_ERROR";
