import { existsSync } from "node:fs";
import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { resolveDataDir } from "@/lib/server/paths";
import { buildSeedDatabase } from "@/lib/server/db/seed";
import type { MockDatabase } from "@/lib/server/db/types";

interface StoreState {
  data: MockDatabase | null;
  queue: Promise<void>;
  filePath: string | null;
}

const globalStore = globalThis as typeof globalThis & {
  __academySupportStore?: StoreState;
};

function state(): StoreState {
  if (!globalStore.__academySupportStore) {
    globalStore.__academySupportStore = {
      data: null,
      queue: Promise.resolve(),
      filePath: null,
    };
  }
  return globalStore.__academySupportStore;
}

export function getMockDbPath(): string {
  return path.join(resolveDataDir(), "mock-db.json");
}

function enqueue<T>(task: () => Promise<T>): Promise<T> {
  const current = state();
  const run = current.queue.then(task, task);
  current.queue = run.then(
    () => undefined,
    () => undefined,
  );
  return run;
}

async function persist(db: MockDatabase, filePath: string): Promise<void> {
  await mkdir(path.dirname(filePath), { recursive: true });
  const json = `${JSON.stringify(db, null, 2)}\n`;
  const tempPath = `${filePath}.${process.pid}.${randomUUID()}.tmp`;
  await writeFile(tempPath, json, "utf8");
  try {
    await rename(tempPath, filePath);
  } catch {
    // На Windows rename может не перезаписать существующий файл.
    await writeFile(filePath, json, "utf8");
    try {
      await import("node:fs/promises").then((fs) => fs.unlink(tempPath));
    } catch {
      // Временный файл не критичен.
    }
  }
}

async function ensureLoaded(): Promise<MockDatabase> {
  const current = state();
  const filePath = getMockDbPath();
  if (current.data && current.filePath === filePath) return current.data;

  await mkdir(path.dirname(filePath), { recursive: true });
  let data: MockDatabase;
  if (existsSync(filePath)) {
    const raw = await readFile(filePath, "utf8");
    try {
      data = JSON.parse(raw) as MockDatabase;
    } catch {
      throw new Error(
        `Файл локальной БД повреждён: ${filePath}. Удалите каталог .data и перезапустите сервер.`,
      );
    }
    if (
      !data ||
      data.schema_version !== 1 ||
      !Array.isArray(data.users) ||
      !Array.isArray(data.tickets) ||
      !Array.isArray(data.auth_tokens) ||
      !Array.isArray(data.attachments) ||
      !Array.isArray(data.prevented_tickets)
    ) {
      throw new Error(
        `Формат локальной БД не поддерживается: ${filePath}. Удалите каталог .data и перезапустите сервер.`,
      );
    }
  } else {
    data = buildSeedDatabase();
    await persist(data, filePath);
  }
  current.data = data;
  current.filePath = filePath;
  return data;
}

/** Чтение из локальной БД. Колбэк не должен изменять данные. */
export function readDb<T>(fn: (db: MockDatabase) => T | Promise<T>): Promise<T> {
  return enqueue(async () => {
    const db = await ensureLoaded();
    return fn(db);
  });
}

/**
 * Запись в локальную БД. Изменения применяются к копии и фиксируются только
 * после успешного завершения колбэка — так исключаются полузаписанные состояния.
 */
export function writeDb<T>(fn: (db: MockDatabase) => T | Promise<T>): Promise<T> {
  return enqueue(async () => {
    const current = await ensureLoaded();
    const draft = structuredClone(current);
    const result = await fn(draft);
    const filePath = getMockDbPath();
    await persist(draft, filePath);
    const store = state();
    store.data = draft;
    store.filePath = filePath;
    return result;
  });
}
