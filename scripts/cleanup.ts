#!/usr/bin/env tsx
/**
 * Очистка локального хранилища:
 *  - просроченные auth_tokens (после 5-минутного grace-окна);
 *  - осиротевшие файлы в uploads/tickets старше 24 часов.
 * Запуск: npm run cleanup. Для production замените на задачу в БД и Nginx.
 */

import { repository } from "@/lib/server/db";
import {
  findOrphanUploadUrls,
  removeUploadUrls,
} from "@/lib/server/uploads";

async function main() {
  const now = new Date();
  const authCutoff = new Date(now.getTime() - 10 * 60 * 1000);
  const fileCutoff = new Date(now.getTime() - 24 * 60 * 60 * 1000);

  const referenced = await repository.listUploadedFileUrls();
  const orphanUrls = await findOrphanUploadUrls(referenced, fileCutoff);
  const deletedTokens = await repository.deleteExpiredAuthTokens(authCutoff);
  if (orphanUrls.length > 0) await removeUploadUrls(orphanUrls);

  console.log(`Удалено просроченных auth_tokens: ${deletedTokens}`);
  console.log(`Удалено осиротевших файлов: ${orphanUrls.length}`);
}

main().catch((error) => {
  console.error("Очистка не выполнена:", error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
