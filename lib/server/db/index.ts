import type { Repository } from "@/lib/server/db/repository";
import { MockRepository } from "@/lib/server/db/mock-repository";

/**
 * Точка замены хранилища.
 *
 * Сейчас используется локальная файловая мок-БД (lib/server/db/mock-repository.ts).
 * Для интеграции с PostgreSQL:
 *   1. Реализуйте интерфейс Repository в lib/server/db/postgres-repository.ts.
 *   2. Замените строку ниже на new PostgresRepository().
 *   3. Убедитесь, что updateTicketStatus пересчитывает статусы ПК и цвет комнаты
 *      в одной транзакции (см. docs/INTEGRATION.md).
 */
export const repository: Repository = new MockRepository();
