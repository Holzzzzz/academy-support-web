#!/usr/bin/env node
/**
 * Самодостаточный smoke-тест:
 *  - при отсутствии production-сборки собирает проект через next build;
 *  - поднимает next start на свободном порту;
 *  - использует временный DATA_DIR и включает MOCK_AUTH_ENABLED;
 *  - запускает scripts/api-smoke.mjs;
 *  - останавливает сервер и удаляет временные данные.
 *
 * Основной .data и запущенный вручную сервер не затрагиваются.
 */

import { spawn, spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import { mkdtemp, rm } from "node:fs/promises";
import net from "node:net";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const nextBin = path.join(root, "node_modules", "next", "dist", "bin", "next");

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function freePort() {
  return new Promise((resolve, reject) => {
    const server = net.createServer();
    server.unref();
    server.on("error", reject);
    server.listen(0, "127.0.0.1", () => {
      const address = server.address();
      const port = typeof address === "object" && address ? address.port : 0;
      server.close((error) => (error ? reject(error) : resolve(port)));
    });
  });
}

async function waitForHealth(base, server) {
  const deadline = Date.now() + 60_000;
  while (Date.now() < deadline) {
    if (server.exitCode !== null) {
      throw new Error(`Next.js завершился до готовности (код ${server.exitCode}).`);
    }
    try {
      const response = await fetch(`${base}/api/health`, { cache: "no-store" });
      if (response.ok) return;
    } catch {
      // Сервер ещё поднимается.
    }
    await sleep(250);
  }
  throw new Error("Next.js не ответил на /api/health за 60 секунд.");
}

async function stopServer(server) {
  if (server.exitCode !== null) return;
  server.kill();
  await Promise.race([
    new Promise((resolve) => server.once("exit", resolve)),
    sleep(5_000),
  ]);
  if (server.exitCode === null) server.kill("SIGKILL");
}

async function main() {
  if (!existsSync(path.join(root, ".next", "BUILD_ID"))) {
    console.log("Production-сборка не найдена, запускаю next build…");
    const build = spawnSync(process.execPath, [nextBin, "build"], {
      cwd: root,
      env: process.env,
      stdio: "inherit",
    });
    if (build.error) throw build.error;
    if (build.status !== 0) throw new Error("next build завершился с ошибкой.");
  }

  const port = await freePort();
  const base = `http://127.0.0.1:${port}`;
  const dataDir = await mkdtemp(path.join(os.tmpdir(), "academy-smoke-"));
  const env = {
    ...process.env,
    DATA_DIR: dataDir,
    APP_URL: base,
    API_URL: base,
    SESSION_COOKIE_SECURE: "false",
    SESSION_TTL_DAYS: "7",
    MOCK_AUTH_ENABLED: "true",
    INTERNAL_API_KEY: "smoke-internal-key-1234567890",
    JWT_SECRET: "smoke-jwt-secret-xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx",
    AI_MOCK_DELAY_MS: "5",
    AI_MOCK_MODE: "success",
    AI_TIMEOUT_MS: "7000",
    TELEGRAM_BOT_NOTIFY_URL: "",
    MAX_BOT_NOTIFY_URL: "",
    ADMIN_TELEGRAM_IDS: "",
    ADMIN_MAX_IDS: "",
    TELEGRAM_DEEPLINK_TEMPLATE: "",
    MAX_DEEPLINK_TEMPLATE: "",
    NEXT_PUBLIC_SW_IN_DEV: "false",
  };

  console.log(`Запуск Next.js на ${base}, DATA_DIR=${dataDir}`);
  const server = spawn(
    process.execPath,
    [nextBin, "start", "-H", "127.0.0.1", "-p", String(port)],
    {
      cwd: root,
      env,
      stdio: ["ignore", "pipe", "pipe"],
    },
  );
  server.stdout.on("data", (chunk) => process.stdout.write(chunk));
  server.stderr.on("data", (chunk) => process.stderr.write(chunk));

  let failed = false;
  try {
    await waitForHealth(base, server);
    console.log("Сервер готов, запускаю API smoke…\n");
    const smoke = spawnSync(
      process.execPath,
      [path.join(root, "scripts", "api-smoke.mjs")],
      {
        cwd: root,
        env: { ...env, BASE_URL: base },
        stdio: "inherit",
      },
    );
    if (smoke.error) throw smoke.error;
    if (smoke.status !== 0) {
      throw new Error("API smoke завершился с ошибкой.");
    }
  } catch (error) {
    failed = true;
    throw error;
  } finally {
    await stopServer(server);
    if (process.env.SMOKE_KEEP === "1") {
      console.log(`Временные данные сохранены: ${dataDir}`);
    } else {
      await rm(dataDir, { recursive: true, force: true });
    }
    if (failed) console.error("Smoke-тест не пройден.");
  }

  console.log("\nИзолированный smoke-тест пройден. Временные данные удалены.");
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
