#!/usr/bin/env tsx
/**
 * Проверяет целостность сида: количество аудиторий и ПК, уникальность
 * идентификаторов/QR, координаты и отсутствие пересечений.
 */

import assert from "node:assert/strict";
import { buildSeedDatabase } from "@/lib/server/db/seed";

const db = buildSeedDatabase();
const rooms = db.rooms;
const workstations = db.workstations;

assert.equal(rooms.length, 16, "Должно быть 16 аудиторий");
assert.equal(workstations.length, 211, "Должно быть 211 ПК");
assert.equal(new Set(rooms.map((room) => room.id)).size, rooms.length, "id аудиторий не уникальны");
assert.equal(
  new Set(rooms.map((room) => room.number)).size,
  rooms.length,
  "номера аудиторий не уникальны",
);
assert.equal(
  new Set(workstations.map((station) => station.id)).size,
  workstations.length,
  "id ПК не уникальны",
);
assert.equal(
  new Set(workstations.map((station) => station.qr_token)).size,
  workstations.length,
  "QR-токены не уникальны",
);

const roomIds = new Set(rooms.map((room) => room.id));
const labels = new Set<string>();
for (const station of workstations) {
  assert.ok(roomIds.has(station.room_id), `ПК #${station.id} ссылается на несуществующую комнату`);
  assert.ok(
    station.pos_x >= 0 && station.pos_x <= 100 && station.pos_y >= 0 && station.pos_y <= 100,
    `ПК #${station.id} вне поля схемы`,
  );
  const labelKey = `${station.room_id}:${station.label.toLocaleLowerCase("ru")}`;
  assert.ok(!labels.has(labelKey), `Дублирующаяся метка ${station.label}`);
  labels.add(labelKey);
}

for (const room of rooms) {
  assert.ok(
    room.svg_coords.x >= 0 &&
      room.svg_coords.y >= 0 &&
      room.svg_coords.x + room.svg_coords.w <= 100.01 &&
      room.svg_coords.y + room.svg_coords.h <= 100.01,
    `Аудитория «${room.title}» вне схемы`,
  );
}

for (let i = 0; i < rooms.length; i += 1) {
  for (let j = i + 1; j < rooms.length; j += 1) {
    const a = rooms[i]!.svg_coords;
    const b = rooms[j]!.svg_coords;
    const overlapX = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x);
    const overlapY = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y);
    assert.ok(
      overlapX <= 0.01 || overlapY <= 0.01,
      `Пересекаются аудитории «${rooms[i]!.title}» и «${rooms[j]!.title}»`,
    );
  }
}

const positions = new Set<string>();
for (const station of workstations) {
  const key = `${station.room_id}:${station.pos_x}:${station.pos_y}`;
  assert.ok(!positions.has(key), `Совпадают позиции ПК в комнате ${station.room_id}`);
  positions.add(key);
}

assert.ok(Array.isArray(db.ticket_events), "Нет ticket_events");
assert.ok(Array.isArray(db.audit_logs), "Нет audit_logs");
for (const ticket of db.tickets) {
  assert.ok(
    db.ticket_events.some((event) => event.ticket_id === ticket.id),
    `У заявки #${ticket.id} нет истории`,
  );
}

console.log(
  `OK: ${rooms.length} аудиторий, ${workstations.length} ПК, ${db.tickets.length} демо-заявок, ${db.ticket_events.length} событий истории`,
);
