import assert from "node:assert/strict";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { after, before, beforeEach, describe, test } from "node:test";
import {
  contrastRatio,
  plaqueInk,
  plaqueInkColor,
} from "@/lib/domain/contrast";
import { deriveRoomColor } from "@/lib/domain/status";
import { repository } from "@/lib/server/db";
import { buildSeedDatabase } from "@/lib/server/db/seed";
import { ApiError } from "@/lib/server/errors";
import { isSameOrigin } from "@/lib/server/origin";
import { publicRoomDetail } from "@/lib/server/public-dto";
import {
  initAuth,
  initLinkAuth,
  getLinkAuthStatus,
} from "@/lib/server/services/auth";
import {
  mergeWorkstationUpdate,
  parseApiUrl,
  parseWorkstationCreate,
} from "@/lib/server/services/admin";
import type { Workstation } from "@/lib/types";

async function expectApiError(promise: Promise<unknown>, code: string) {
  await assert.rejects(promise, (error: unknown) => {
    assert.ok(error instanceof ApiError, `ожидалась ApiError, получено ${String(error)}`);
    assert.equal(error.code, code);
    return true;
  });
}

describe("Логика без сервера", () => {
  test("цвет аудитории: порог, critical и отключение critical", () => {
    assert.equal(
      deriveRoomColor({ has_open_tickets: false, has_critical_open_ticket: false, affected_workstations: 0 }),
      "green",
    );
    assert.equal(
      deriveRoomColor({ has_open_tickets: false, has_critical_open_ticket: false, affected_workstations: 1 }),
      "yellow",
    );
    assert.equal(
      deriveRoomColor({
        has_open_tickets: true,
        has_critical_open_ticket: true,
        affected_workstations: 1,
      }),
      "red",
    );
    assert.equal(
      deriveRoomColor({
        has_open_tickets: true,
        has_critical_open_ticket: true,
        affected_workstations: 1,
        critical_forces_red: false,
      }),
      "yellow",
    );
    assert.equal(
      deriveRoomColor({
        has_open_tickets: false,
        has_critical_open_ticket: false,
        affected_workstations: 3,
      }),
      "red",
    );
  });

  test("контраст и выбор цвета текста", () => {
    assert.equal(contrastRatio("#000000", "#ffffff") > 20, true);
    assert.equal(plaqueInk("#e6e1d8"), "dark");
    assert.equal(plaqueInk("#17233e"), "light");
    assert.equal(plaqueInkColor("#e6e1d8"), "#10151d");
  });

  test("Origin/Referer проверяются для мутирующих запросов", () => {
    const expected = ["http://localhost:3000"];
    assert.equal(
      isSameOrigin({
        method: "POST",
        origin: "http://localhost:3000",
        referer: null,
        expectedOrigins: expected,
      }),
      true,
    );
    assert.equal(
      isSameOrigin({
        method: "POST",
        origin: "https://evil.example",
        referer: null,
        expectedOrigins: expected,
      }),
      false,
    );
    assert.equal(
      isSameOrigin({
        method: "PATCH",
        origin: null,
        referer: "http://localhost:3000/profile",
        expectedOrigins: expected,
      }),
      true,
    );
    assert.equal(
      isSameOrigin({
        method: "DELETE",
        origin: null,
        referer: null,
        expectedOrigins: expected,
      }),
      false,
    );
    assert.equal(
      isSameOrigin({
        method: "GET",
        origin: "https://evil.example",
        referer: null,
        expectedOrigins: expected,
      }),
      true,
    );
  });
});

describe("MockRepository и сервисы", { concurrency: false }, () => {
  let root = "";
  let counter = 0;

  before(async () => {
    root = await mkdtemp(path.join(os.tmpdir(), "academy-support-test-"));
    process.env.MOCK_AUTH_ENABLED = "true";
  });

  beforeEach(() => {
    counter += 1;
    process.env.DATA_DIR = path.join(root, `db-${counter}`);
  });

  after(async () => {
    await rm(root, { recursive: true, force: true });
  });

  test("api_url валидируется и не попадает в публичный ответ", async () => {
    const create = parseWorkstationCreate({
      room_id: 1,
      label: "PC-01",
      pos_x: 10,
      pos_y: 10,
      api_url: "http://192.168.10.15:9100",
    });
    assert.equal(create.api_url, "http://192.168.10.15:9100");
    assert.equal(create.manual_status, null);
    assert.equal(parseApiUrl("192.168.10.15"), "192.168.10.15");
    assert.throws(() => parseApiUrl("javascript:alert(1)"), ApiError);
    assert.equal(
      mergeWorkstationUpdate({} as Workstation, { manual_status: "broken" }).manual_status,
      "broken",
    );

    const room = await repository.getRoom(1);
    assert.ok(room);
    assert.ok(room.workstations.some((station) => station.api_url));
    const safe = publicRoomDetail(room);
    assert.equal(safe.workstations.some((station) => "api_url" in station), false);
  });

  test("ручной статус ПК сохраняется после заявки и закрытия", async () => {
    const original = await repository.getWorkstation(1);
    assert.ok(original);
    const manual = await repository.updateWorkstation(1, { manual_status: "broken" });
    assert.equal(manual.status, "broken");
    assert.equal(manual.status_source, "manual");

    const created = await repository.createTicket({
      author_id: 2,
      room_id: 1,
      description: "Проверка ручного статуса",
      workstation_ids: [1],
      priority: "normal",
      ai_summary: null,
      ai_advice_shown: false,
      attachments: [],
      now: new Date(),
    });
    assert.equal((await repository.getWorkstation(1))?.status, "broken");
    assert.equal(created.events.length, 1);

    const cleared = await repository.updateWorkstation(1, { manual_status: null });
    assert.equal(cleared.status, "warning");
    assert.equal(cleared.status_source, "tickets");

    const admin = await repository.getUserById(1);
    assert.ok(admin);
    const resolved = await repository.updateTicketStatus(
      created.id,
      "resolved",
      admin,
      "Проверено",
    );
    assert.equal((await repository.getWorkstation(1))?.status, "ok");
    const event = resolved.ticket.events.at(-1);
    assert.equal(event?.actor_role, "admin");
    assert.equal(event?.comment, "Проверено");
  });

  test("старая схема БД мигрирует без потери заявок", async () => {
    const old = structuredClone(buildSeedDatabase()) as unknown as Record<
      string,
      unknown
    >;
    old.schema_version = 3;
    old.seed_version = 7;
    delete old.ticket_events;
    delete old.audit_logs;
    for (const user of old.users as Array<Record<string, unknown>>) {
      delete user.telegram_username;
      delete user.max_username;
    }
    for (const station of old.workstations as Array<Record<string, unknown>>) {
      delete station.manual_status;
    }
    for (const token of old.auth_tokens as Array<Record<string, unknown>>) {
      delete token.purpose;
      delete token.link_user_id;
    }
    const dir = process.env.DATA_DIR!;
    await mkdir(dir, { recursive: true });
    await writeFile(
      path.join(dir, "mock-db.json"),
      `${JSON.stringify(old)}\n`,
      "utf8",
    );

    const user = await repository.getUserById(1);
    assert.ok(user);
    assert.equal(user.telegram_username, "admin");
    assert.equal((await repository.getWorkstation(1))?.manual_status, null);
    assert.ok((await repository.getTicket(1))?.events.length);
    assert.deepEqual(await repository.listAuditLogs(), []);

    const persisted = JSON.parse(
      await readFile(path.join(dir, "mock-db.json"), "utf8"),
    ) as { schema_version: number; seed_version: number };
    assert.equal(persisted.schema_version, 4);
    assert.equal(persisted.seed_version, 8);
  });

  test("профиль удаляется каскадно, но последний администратор защищён", async () => {
    await expectApiError(repository.updateUserRole(1, "student"), "CONFLICT");
    await expectApiError(repository.deleteUser(1), "CONFLICT");

    const extra = await repository.createTicket({
      author_id: 2,
      room_id: 1,
      description: "Заявка с вложением",
      workstation_ids: [1],
      priority: "normal",
      ai_summary: null,
      ai_advice_shown: false,
      attachments: [
        {
          file_url: "/uploads/tickets/test/photo.png",
          file_type: "image",
          file_name: "photo.png",
          mime_type: "image/png",
          size_bytes: 10,
        },
      ],
      now: new Date(),
    });
    assert.equal(extra.author_id, 2);
    const removed = await repository.deleteUser(2);
    assert.equal(removed.deleted_tickets, 3);
    assert.equal(removed.deleted_attachments.includes("/uploads/tickets/test/photo.png"), true);
    assert.equal(await repository.getUserById(2), null);
    assert.equal(await repository.getTicket(1), null);
    assert.equal((await repository.listTickets({ author_id: 2 })).tickets.length, 0);
  });

  test("пакетная расстановка ПК атомарна", async () => {
    const updated = await repository.updateWorkstationLayout([
      { id: 1, label: "PC-TEST", pos_x: 12.5, pos_y: 34.5 },
    ]);
    assert.equal(updated[0]?.label, "PC-TEST");
    assert.equal(updated[0]?.pos_x, 12.5);
    await assert.rejects(
      repository.updateWorkstationLayout([
        { id: 1, pos_x: 80, pos_y: 80 },
        { id: 9_999_999, pos_x: 10, pos_y: 10 },
      ]),
    );
    const afterFailure = await repository.getWorkstation(1);
    assert.equal(afterFailure?.pos_x, 12.5);
    assert.equal(afterFailure?.pos_y, 34.5);
  });

  test("повторная отправка кода соблюдает кулдаун и инвалидирует старый токен", async () => {
    const t0 = new Date("2026-01-01T00:00:00.000Z");
    process.env.TELEGRAM_DEEPLINK_TEMPLATE = "";
    const first = await initAuth("telegram", { now: t0 });
    assert.equal(first.purpose, "login");
    await expectApiError(
      initAuth("telegram", {
        replaceToken: first.token,
        now: new Date(t0.getTime() + 10_000),
      }),
      "RATE_LIMITED",
    );
    const second = await initAuth("telegram", {
      replaceToken: first.token,
      now: new Date(t0.getTime() + 31_000),
    });
    assert.notEqual(second.token, first.token);
    assert.equal(await repository.getAuthTokenByToken(first.token), null);
    assert.equal((await repository.getAuthTokenByToken(second.token))?.purpose, "login");
  });

  test("привязка второго мессенджера и защита от чужого аккаунта", async () => {
    const user = await repository.getUserById(2);
    assert.ok(user);
    const link = await initLinkAuth(user, "max");
    assert.equal(link.purpose, "link");
    const record = await repository.getAuthTokenByToken(link.token);
    assert.equal(record?.link_user_id, 2);
    const confirmed = await repository.confirmAuth({
      token: link.token,
      provider: "max",
      messenger_user_id: "unit-max-user",
      username: "max_alex",
      first_name: "Алексей",
      last_name: "Смирнов",
      new_user_role: "student",
      now: new Date(),
    });
    assert.equal(confirmed.user.id, 2);
    assert.equal(confirmed.user.max_id, "unit-max-user");
    assert.equal(confirmed.user.max_username, "max_alex");
    const status = await getLinkAuthStatus(link.token, 2);
    assert.equal(status.data.status, "confirmed");

    const other = await repository.getUserById(3);
    assert.ok(other);
    const conflicting = await initLinkAuth(other, "max");
    await expectApiError(
      repository.confirmAuth({
        token: conflicting.token,
        provider: "max",
        messenger_user_id: "unit-max-user",
        username: "other",
        first_name: "Елена",
        last_name: "Кузнецова",
        new_user_role: "teacher",
        now: new Date(),
      }),
      "MESSENGER_ALREADY_LINKED",
    );
  });

  test("статистика фильтруется по периоду и аудитории", async () => {
    const all = await repository.getAdminStats(14);
    assert.equal(all.totals.tickets, 4);
    assert.equal(all.period.length, 14);
    assert.equal(all.room_id, null);

    const room = await repository.getAdminStats(14, 1);
    assert.equal(room.room_id, 1);
    assert.equal(room.by_room.length, 1);
    assert.equal(room.totals.rooms, 1);
    assert.equal(room.totals.tickets, 1);
    assert.equal(room.period.reduce((sum, item) => sum + item.tickets, 0), 1);
    await expectApiError(repository.getAdminStats(14, 999), "ROOM_NOT_FOUND");
  });

  test("дубли открытых заявок не раскрывают лишнего", async () => {
    const duplicates = await repository.listOpenTicketDuplicates(4, [10], 2);
    assert.equal(duplicates.length, 1);
    assert.equal(duplicates[0]?.ticket_id, 2);
    assert.equal(duplicates[0]?.is_mine, false);
  });

  test("журнал аудита фильтруется по действию, автору и тексту", async () => {
    await repository.recordAuditLog({
      actor_id: 1,
      actor_name: "Мария Орлова",
      actor_role: "admin",
      action: "settings.update",
      entity_type: "settings",
      entity_id: null,
      summary: "Изменены настройки сервиса",
      details: null,
    });
    await repository.recordAuditLog({
      actor_id: 2,
      actor_name: "Алексей Смирнов",
      actor_role: "student",
      action: "profile.delete",
      entity_type: "profile",
      entity_id: 2,
      summary: "Профиль #2 удалён",
      details: null,
    });
    const byAction = await repository.listAuditLogs(100, {
      action: "settings.update",
    });
    assert.equal(byAction.length, 1);
    assert.equal(byAction[0]?.actor_name, "Мария Орлова");
    assert.equal((await repository.listAuditLogs(100, { actor_id: 2 })).length, 1);
    assert.equal((await repository.listAuditLogs(100, { query: "настройки" })).length, 1);
    assert.equal(
      (await repository.listAuditLogs(100, { from: "2999-01-01" })).length,
      0,
    );
  });
});
