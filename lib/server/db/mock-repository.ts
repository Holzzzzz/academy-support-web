import { randomInt } from "node:crypto";
import { ROOM_LAYOUTS, type RoomLayout } from "@/config/floorplan";
import {
  WORKSTATION_SPEC_PROFILES,
  WORKSTATION_SEEDS,
  type WorkstationSeed,
} from "@/config/workstations";
import {
  deriveRoomColor,
  deriveWorkstationStatus,
  isTicketOpen,
} from "@/lib/domain/status";
import { ApiError } from "@/lib/server/errors";
import type {
  AuthTokenRecord,
  ConfirmAuthOutcome,
  ConfirmAuthRecord,
  CreateAuthTokenRecord,
  CreateTicketRecord,
  MockDatabase,
  StoredTicket,
} from "@/lib/server/db/types";
import type { Repository, TicketListFilters, UserProfileUpdate } from "@/lib/server/db/repository";
import { readDb, writeDb } from "@/lib/server/db/store";
import type {
  Attachment,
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
  WorkstationSpecs,
  WorkstationStatus,
} from "@/lib/types";

function layoutFor(roomId: number): RoomLayout {
  const layout = ROOM_LAYOUTS.find((room) => room.id === roomId);
  if (!layout) {
    throw new ApiError(404, "ROOM_NOT_FOUND", "Аудитория не найдена.");
  }
  return layout;
}

function seedsForRoom(roomId: number): WorkstationSeed[] {
  return WORKSTATION_SEEDS.filter((seed) => seed.room_id === roomId);
}

function specsFor(seed: WorkstationSeed): WorkstationSpecs {
  return structuredClone(WORKSTATION_SPEC_PROFILES[seed.specs_profile]);
}

function openTickets(db: MockDatabase, roomId?: number): StoredTicket[] {
  return db.tickets.filter(
    (ticket) => isTicketOpen(ticket.status) && (roomId === undefined || ticket.room_id === roomId),
  );
}

function workstationPriorityMap(db: MockDatabase, roomId: number): Map<number, TicketPriority[]> {
  const map = new Map<number, TicketPriority[]>();
  for (const ticket of openTickets(db, roomId)) {
    for (const stationId of ticket.workstation_ids) {
      const list = map.get(stationId) ?? [];
      list.push(ticket.priority);
      map.set(stationId, list);
    }
  }
  return map;
}

function workstationStatusMap(db: MockDatabase, roomId: number): Map<number, WorkstationStatus> {
  const priorities = workstationPriorityMap(db, roomId);
  const result = new Map<number, WorkstationStatus>();
  for (const seed of seedsForRoom(roomId)) {
    result.set(seed.id, deriveWorkstationStatus(priorities.get(seed.id) ?? []));
  }
  return result;
}

function buildWorkstation(
  seed: WorkstationSeed,
  statuses: Map<number, WorkstationStatus>,
): Workstation {
  return {
    id: seed.id,
    room_id: seed.room_id,
    label: seed.label,
    pos_x: seed.pos_x,
    pos_y: seed.pos_y,
    status: statuses.get(seed.id) ?? "ok",
    qr_token: seed.qr_token,
    specs: specsFor(seed),
  };
}

function buildRoomSummary(db: MockDatabase, roomId: number): RoomSummary {
  const layout = layoutFor(roomId);
  const tickets = openTickets(db, roomId);
  const affected = new Set<number>();
  for (const ticket of tickets) {
    for (const stationId of ticket.workstation_ids) affected.add(stationId);
  }
  return {
    id: layout.id,
    number: layout.number,
    floor: layout.floor,
    svg_coords: layout.svg_coords,
    status_color: deriveRoomColor({
      has_open_tickets: tickets.length > 0,
      has_critical_open_ticket: tickets.some((ticket) => ticket.priority === "critical"),
      affected_workstations: affected.size,
    }),
    open_tickets_count: tickets.length,
    affected_workstations_count: affected.size,
    total_workstations: seedsForRoom(roomId).length,
  };
}

function buildAttachment(record: MockDatabase["attachments"][number]): Attachment {
  return {
    id: record.id,
    file_url: record.file_url,
    file_type: record.file_type,
    file_name: record.file_name,
    mime_type: record.mime_type,
    size_bytes: record.size_bytes,
  };
}

function buildTicket(db: MockDatabase, stored: StoredTicket): Ticket {
  const layout = ROOM_LAYOUTS.find((room) => room.id === stored.room_id);
  const author = db.users.find((user) => user.id === stored.author_id);
  const statuses = workstationStatusMap(db, stored.room_id);
  const workstations = stored.workstation_ids
    .map((stationId) => WORKSTATION_SEEDS.find((seed) => seed.id === stationId))
    .filter((seed): seed is WorkstationSeed => Boolean(seed))
    .map((seed) => ({
      id: seed.id,
      label: seed.label,
      pos_x: seed.pos_x,
      pos_y: seed.pos_y,
      status: statuses.get(seed.id) ?? "ok",
    }));

  return {
    id: stored.id,
    author_id: stored.author_id,
    room_id: stored.room_id,
    description: stored.description,
    status: stored.status,
    priority: stored.priority,
    ai_summary: stored.ai_summary,
    ai_advice_shown: stored.ai_advice_shown,
    created_at: stored.created_at,
    updated_at: stored.updated_at,
    author: author
      ? {
          id: author.id,
          first_name: author.first_name,
          last_name: author.last_name,
          role: author.role,
          group_name: author.group_name,
          username: author.username,
        }
      : {
          id: stored.author_id,
          first_name: "Удалённый",
          last_name: "пользователь",
          role: "student",
          group_name: null,
          username: null,
        },
    room: {
      id: stored.room_id,
      number: layout?.number ?? String(stored.room_id),
      floor: layout?.floor ?? 0,
    },
    workstations,
    attachments: db.attachments
      .filter((attachment) => attachment.ticket_id === stored.id)
      .sort((a, b) => a.id - b.id)
      .map(buildAttachment),
  };
}

function assertWorkstationsBelongToRoom(roomId: number, workstationIds: number[]): void {
  const allowed = new Set(seedsForRoom(roomId).map((seed) => seed.id));
  for (const id of workstationIds) {
    if (!allowed.has(id)) {
      throw new ApiError(
        400,
        "WORKSTATION_NOT_FOUND",
        `Компьютер #${id} не относится к выбранной аудитории.`,
      );
    }
  }
}

function statsFor(db: MockDatabase, authorId?: number): TicketStats {
  const tickets = authorId
    ? db.tickets.filter((ticket) => ticket.author_id === authorId)
    : db.tickets;
  const prevented = authorId
    ? db.prevented_tickets.filter((record) => record.author_id === authorId).length
    : db.prevented_tickets.length;
  return {
    total: tickets.length,
    new: tickets.filter((ticket) => ticket.status === "new").length,
    in_progress: tickets.filter((ticket) => ticket.status === "in_progress").length,
    resolved: tickets.filter((ticket) => ticket.status === "resolved").length,
    prevented,
  };
}

export class MockRepository implements Repository {
  async createAuthToken(
    input: CreateAuthTokenRecord,
  ): Promise<{ token: string; code: string; provider: "telegram" | "max"; expires_at: string }> {
    return writeDb(async (db) => {
      let code = "";
      let attempt = 0;
      do {
        code = String(randomInt(0, 1_000_000)).padStart(6, "0");
        attempt += 1;
      } while (
        attempt < 100 &&
        db.auth_tokens.some(
          (record) =>
            record.code === code &&
            record.status === "pending" &&
            new Date(record.expires_at).getTime() > input.now.getTime(),
        )
      );
      const record: AuthTokenRecord = {
        token: input.token,
        code,
        user_id: null,
        provider: input.provider,
        status: "pending",
        expires_at: input.expires_at,
        created_at: input.created_at,
        confirmed_at: null,
      };
      db.auth_tokens.push(record);
      return {
        token: record.token,
        code: record.code,
        provider: record.provider,
        expires_at: record.expires_at,
      };
    });
  }

  async getAuthTokenByToken(token: string) {
    return readDb((db) => {
      const record = db.auth_tokens.find((item) => item.token === token);
      if (!record) return null;
      return {
        token: record.token,
        code: record.code,
        user_id: record.user_id,
        provider: record.provider,
        status: record.status,
        expires_at: record.expires_at,
        created_at: record.created_at,
        confirmed_at: record.confirmed_at,
      };
    });
  }

  async confirmAuth(input: ConfirmAuthRecord): Promise<ConfirmAuthOutcome> {
    return writeDb((db) => {
      let record = db.auth_tokens.find((item) => item.token === input.token);
      if (record && record.provider !== input.provider) {
        throw new ApiError(400, "PROVIDER_MISMATCH", "Токен выдан для другого мессенджера.");
      }
      if (!record) {
        record = db.auth_tokens.find(
          (item) =>
            item.code === input.token &&
            item.provider === input.provider &&
            item.status === "pending",
        );
      }
      if (!record) {
        throw new ApiError(400, "TOKEN_INVALID", "Токен авторизации не найден.");
      }
      if (record.status === "confirmed") {
        throw new ApiError(400, "TOKEN_ALREADY_USED", "Токен авторизации уже использован.");
      }
      if (new Date(record.expires_at).getTime() <= input.now.getTime()) {
        throw new ApiError(400, "TOKEN_EXPIRED", "Срок действия токена авторизации истёк.");
      }
      if (record.provider !== input.provider) {
        throw new ApiError(400, "PROVIDER_MISMATCH", "Токен выдан для другого мессенджера.");
      }

      const existing = db.users.find((user) =>
        input.provider === "telegram"
          ? user.telegram_id === input.messenger_user_id
          : user.max_id === input.messenger_user_id,
      );
      let user: User;
      let isNewUser = false;

      if (existing) {
        user = existing;
        if (!user.username && input.username) user.username = input.username;
      } else {
        isNewUser = true;
        user = {
          id: Math.max(0, ...db.users.map((item) => item.id)) + 1,
          first_name: input.first_name?.trim() ?? "",
          last_name: input.last_name?.trim() ?? "",
          role: input.new_user_role,
          group_name: null,
          telegram_id: input.provider === "telegram" ? input.messenger_user_id : null,
          max_id: input.provider === "max" ? input.messenger_user_id : null,
          username: input.username,
          created_at: input.now.toISOString(),
        };
        db.users.push(user);
      }

      record.status = "confirmed";
      record.user_id = user.id;
      record.confirmed_at = input.now.toISOString();

      return { user: structuredClone(user), is_new_user: isNewUser };
    });
  }

  async getUserById(id: number): Promise<User | null> {
    return readDb((db) => {
      const user = db.users.find((item) => item.id === id);
      return user ? structuredClone(user) : null;
    });
  }

  async findUserByMessengerId(
    provider: "telegram" | "max",
    messengerId: string,
  ): Promise<User | null> {
    return readDb((db) => {
      const user = db.users.find((item) =>
        provider === "telegram"
          ? item.telegram_id === messengerId
          : item.max_id === messengerId,
      );
      return user ? structuredClone(user) : null;
    });
  }

  async updateUserProfile(userId: number, input: UserProfileUpdate): Promise<User> {
    return writeDb((db) => {
      const user = db.users.find((item) => item.id === userId);
      if (!user) throw new ApiError(404, "NOT_FOUND", "Пользователь не найден.");
      user.first_name = input.first_name;
      user.last_name = input.last_name;
      user.role = input.role;
      user.group_name = input.group_name;
      return structuredClone(user);
    });
  }

  async listRooms(): Promise<RoomSummary[]> {
    return readDb((db) => ROOM_LAYOUTS.map((room) => buildRoomSummary(db, room.id)));
  }

  async getRoom(roomId: number): Promise<RoomDetail | null> {
    return readDb((db) => {
      const layout = ROOM_LAYOUTS.find((room) => room.id === roomId);
      if (!layout) return null;
      const summary = buildRoomSummary(db, roomId);
      const statuses = workstationStatusMap(db, roomId);
      return {
        ...summary,
        workstations: seedsForRoom(roomId).map((seed) => buildWorkstation(seed, statuses)),
      };
    });
  }

  async findWorkstationByQrToken(qrToken: string) {
    return readDb((db) => {
      const seed = WORKSTATION_SEEDS.find((item) => item.qr_token === qrToken);
      if (!seed) return null;
      const statuses = workstationStatusMap(db, seed.room_id);
      return {
        workstation: buildWorkstation(seed, statuses),
        room: buildRoomSummary(db, seed.room_id),
      };
    });
  }

  async listTickets(filters: TicketListFilters): Promise<{ tickets: Ticket[]; meta: TicketStats }> {
    return readDb((db) => {
      const accessible = filters.author_id
        ? db.tickets.filter((ticket) => ticket.author_id === filters.author_id)
        : db.tickets;
      const search = filters.search?.trim().toLowerCase();
      const filtered = accessible
        .filter((ticket) => !filters.statuses?.length || filters.statuses.includes(ticket.status))
        .filter((ticket) => filters.room_id === undefined || ticket.room_id === filters.room_id)
        .filter((ticket) => !filters.priority || ticket.priority === filters.priority)
        .filter((ticket) => {
          if (!search) return true;
          const author = db.users.find((user) => user.id === ticket.author_id);
          const room = ROOM_LAYOUTS.find((layout) => layout.id === ticket.room_id);
          const haystack = [
            String(ticket.id),
            `#${ticket.id}`,
            ticket.description,
            ticket.ai_summary ?? "",
            room?.number ?? "",
            author?.first_name ?? "",
            author?.last_name ?? "",
            author?.group_name ?? "",
          ]
            .join(" ")
            .toLowerCase();
          return haystack.includes(search);
        })
        .slice()
        .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime())
        .map((ticket) => buildTicket(db, ticket));

      return {
        tickets: filtered,
        meta: statsFor(db, filters.author_id),
      };
    });
  }

  async getTicket(ticketId: number): Promise<Ticket | null> {
    return readDb((db) => {
      const ticket = db.tickets.find((item) => item.id === ticketId);
      return ticket ? buildTicket(db, ticket) : null;
    });
  }

  async createTicket(input: CreateTicketRecord): Promise<Ticket> {
    return writeDb((db) => {
      const layout = ROOM_LAYOUTS.find((room) => room.id === input.room_id);
      if (!layout) {
        throw new ApiError(404, "ROOM_NOT_FOUND", "Аудитория не найдена.");
      }
      if (!db.users.some((user) => user.id === input.author_id)) {
        throw new ApiError(401, "UNAUTHORIZED", "Автор заявки не найден.");
      }
      const workstationIds = [...new Set(input.workstation_ids)];
      assertWorkstationsBelongToRoom(input.room_id, workstationIds);

      const now = input.now.toISOString();
      const ticketId = Math.max(0, ...db.tickets.map((ticket) => ticket.id)) + 1;
      let attachmentId = Math.max(0, ...db.attachments.map((attachment) => attachment.id));
      const stored: StoredTicket = {
        id: ticketId,
        author_id: input.author_id,
        room_id: input.room_id,
        description: input.description,
        status: "new",
        priority: input.priority,
        ai_summary: input.ai_summary,
        ai_advice_shown: input.ai_advice_shown,
        created_at: now,
        updated_at: now,
        workstation_ids: workstationIds,
      };
      db.tickets.push(stored);
      for (const attachment of input.attachments) {
        attachmentId += 1;
        db.attachments.push({
          id: attachmentId,
          ticket_id: ticketId,
          file_url: attachment.file_url,
          file_type: attachment.file_type,
          file_name: attachment.file_name,
          mime_type: attachment.mime_type,
          size_bytes: attachment.size_bytes,
          created_at: now,
        });
      }
      return buildTicket(db, stored);
    });
  }

  async updateTicketStatus(ticketId: number, status: TicketStatus): Promise<TicketStatusUpdate> {
    return writeDb((db) => {
      const ticket = db.tickets.find((item) => item.id === ticketId);
      if (!ticket) {
        throw new ApiError(404, "TICKET_NOT_FOUND", "Заявка не найдена.");
      }
      const now = new Date().toISOString();
      ticket.status = status;
      ticket.updated_at = now;
      const room = buildRoomSummary(db, ticket.room_id);
      const statuses = workstationStatusMap(db, ticket.room_id);
      const workstations = seedsForRoom(ticket.room_id)
        .map((seed) => ({ id: seed.id, status: statuses.get(seed.id) ?? ("ok" as const) }))
        .sort((a, b) => a.id - b.id);
      return {
        ticket_id: ticket.id,
        status: ticket.status,
        room_status_color: room.status_color,
        updated_at: now,
        workstations,
        ticket: buildTicket(db, ticket),
      };
    });
  }

  async recordPrevented(input: {
    author_id: number;
    room_id: number;
    workstation_ids: number[];
    ai_summary: string | null;
    now: Date;
  }): Promise<PreventedTicketRecord> {
    return writeDb((db) => {
      if (!ROOM_LAYOUTS.some((room) => room.id === input.room_id)) {
        throw new ApiError(404, "ROOM_NOT_FOUND", "Аудитория не найдена.");
      }
      const workstationIds = [...new Set(input.workstation_ids)];
      assertWorkstationsBelongToRoom(input.room_id, workstationIds);
      const record: PreventedTicketRecord = {
        id: Math.max(0, ...db.prevented_tickets.map((item) => item.id)) + 1,
        author_id: input.author_id,
        room_id: input.room_id,
        workstation_ids: workstationIds,
        ai_summary: input.ai_summary,
        created_at: input.now.toISOString(),
      };
      db.prevented_tickets.push(record);
      return structuredClone(record);
    });
  }
}
