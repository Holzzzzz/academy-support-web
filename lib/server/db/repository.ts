import type {
  PreventedTicketRecord,
  RoomDetail,
  RoomSummary,
  Ticket,
  TicketPriority,
  TicketStats,
  TicketStatus,
  TicketStatusUpdate,
  User,
  Workstation,
} from "@/lib/types";
import type {
  ConfirmAuthOutcome,
  ConfirmAuthRecord,
  CreateAuthTokenRecord,
  CreateTicketRecord,
} from "@/lib/server/db/types";

export interface TicketListFilters {
  author_id?: number;
  statuses?: TicketStatus[];
  room_id?: number;
  priority?: TicketPriority;
  search?: string;
}

export interface UserProfileUpdate {
  first_name: string;
  last_name: string;
  role: "student" | "teacher";
  group_name: string | null;
}

export interface WorkstationQrLookup {
  workstation: Workstation;
  room: RoomSummary;
}

export interface RecordPreventedInput {
  author_id: number;
  room_id: number;
  workstation_ids: number[];
  ai_summary: string | null;
  now: Date;
}

/**
 * Единственный контракт между API и хранилищем.
 * Для PostgreSQL нужно реализовать этот интерфейс и заменить экспорт
 * в lib/server/db/index.ts — остальной код менять не придётся.
 *
 * Важно: реализация updateTicketStatus должна в той же транзакции
 * пересчитать workstations.status и rooms.status_color.
 */
export interface Repository {
  createAuthToken(input: CreateAuthTokenRecord): Promise<{ token: string; code: string; provider: "telegram" | "max"; expires_at: string }>;
  getAuthTokenByToken(token: string): Promise<{
    token: string;
    code: string;
    user_id: number | null;
    provider: "telegram" | "max";
    status: "pending" | "confirmed";
    expires_at: string;
    created_at: string;
    confirmed_at: string | null;
  } | null>;
  confirmAuth(input: ConfirmAuthRecord): Promise<ConfirmAuthOutcome>;

  getUserById(id: number): Promise<User | null>;
  findUserByMessengerId(provider: "telegram" | "max", messengerId: string): Promise<User | null>;
  updateUserProfile(userId: number, input: UserProfileUpdate): Promise<User>;

  listRooms(): Promise<RoomSummary[]>;
  getRoom(roomId: number): Promise<RoomDetail | null>;
  findWorkstationByQrToken(qrToken: string): Promise<WorkstationQrLookup | null>;

  listTickets(filters: TicketListFilters): Promise<{ tickets: Ticket[]; meta: TicketStats }>;
  getTicket(ticketId: number): Promise<Ticket | null>;
  createTicket(input: CreateTicketRecord): Promise<Ticket>;
  updateTicketStatus(ticketId: number, status: TicketStatus): Promise<TicketStatusUpdate>;
  recordPrevented(input: RecordPreventedInput): Promise<PreventedTicketRecord>;
}
