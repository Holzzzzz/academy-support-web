# Интеграция с остальными частями проекта

Этот документ — памятка для команды PostgreSQL, ботов и Qwen. Часть №2
намеренно не делает миграции и не хранит SQL в UI: весь доступ к данным идёт
через один интерфейс.

## Точка замены хранилища

1. Контракт: [`lib/server/db/repository.ts`](../lib/server/db/repository.ts).
2. Локальная реализация: [`lib/server/db/mock-repository.ts`](../lib/server/db/mock-repository.ts).
3. Singleton, который импортируют API и серверные компоненты:
   [`lib/server/db/index.ts`](../lib/server/db/index.ts).

Для PostgreSQL:

1. Реализуйте `Repository` в, например, `lib/server/db/postgres-repository.ts`.
2. Замените `new MockRepository()` на `new PostgresRepository()` в
   `lib/server/db/index.ts`.
3. Остальной код (API, правила цветов, UI) не меняется.

`Repository` намеренно включает не только CRUD, но и операции, которые должны
быть атомарными: `confirmAuth`, `createTicket`, `updateTicketStatus`.

## Что нужно добавить к таблицам из ТЗ

Таблицы `users`, `auth_tokens`, `rooms`, `workstations`, `tickets`,
`ticket_workstations`, `attachments` уже описаны в ТЗ №1. Для части №2
требуются следующие поля/сущности.

### `users`

| Поле | Тип (ориентир) | Зачем |
| --- | --- | --- |
| `username` | `text null` | `contact_username` в уведомлении боту |
| `telegram_username` | `text null` | Отдельный `@username` Telegram; не смешивать с Max |
| `max_username` | `text null` | Отдельный `@username` Max |

`first_name`, `last_name`, `role`, `group_name`, `telegram_id`, `max_id`,
`created_at` уже есть в ТЗ. Незаполненный профиль определяется по пустым
имени/фамилии (и группе для студента) — отдельный флаг не обязателен, но
допустим.

### `auth_tokens`

| Поле | Тип (ориентир) | Зачем |
| --- | --- | --- |
| `code` | `varchar(6)` | 6-значный код с экрана входа |
| `user_id` | `bigint null` | До подтверждения пользователя ещё нет |
| `confirmed_at` | `timestamptz null` | Диагностика и проверка grace-окна |
| `purpose` | `text not null default 'login'` | `login` или `link` |
| `link_user_id` | `bigint null` | Владелец профиля для link-токена |

- `token` — UUID из диплинка, уникальный.
- `provider` — `telegram` или `max` (если в БД принято `tg`, маппьте в адаптере).
- `status` — `pending` / `confirmed`.
- Код должен быть уникальным среди активных `pending`-токенов. Удобно сделать
  частичный уникальный индекс по `code WHERE status = 'pending'`.
- Link-токен создаётся только для авторизованного пользователя и при
  подтверждении привязывает `provider`/`messenger_user_id` к `link_user_id`,
  не создавая нового пользователя. Занятый другим профилем мессенджер —
  `409 MESSENGER_ALREADY_LINKED`; уже привязанный провайдер —
  `409 PROVIDER_ALREADY_LINKED`. В `confirmAuth` нужно различать `purpose`.

### `rooms`

Поля из ТЗ: `id`, `number`, `floor`, `svg_coords`, `status_color`. Для
управления схемой через админ-панель нужны дополнительные поля:

| Поле | Тип (ориентир) | Зачем |
| --- | --- | --- |
| `title` | `text not null` | Название аудитории в карточке и фильтрах |
| `icon` | `text not null default 'code'` | `code` / `terminal` / `network` / `cpu` |
| `specs_profile` | `text not null default 'informatics'` | Профиль железа для новых ПК |
| `yellow_threshold` | `int null` | Индивидуальный порог жёлтого (null — глобальный) |
| `red_threshold` | `int null` | Индивидуальный порог красного (null — глобальный) |
| `brand_color_1` | `varchar(7) not null` | Фирменный цвет плашки аудитории (`#RRGGBB`) |
| `brand_color_2` | `varchar(7) null` | Второй цвет градиента; null — сплошная заливка |

`number` должен быть уникальным. В актуальном сиде это внутренние номера 1–16
(для сопоставления с планом), в интерфейсе показывается `title`.
`config/floorplan.ts` — только сид/дефолт; после первого запуска источник
истины — БД, координаты, цвета, зоны и пороги меняются через `/api/admin/rooms`.

### Сид схемы 3-го этажа

- Этаж: **3** (не 2).
- Зоны этажа (`floor.zones` в `config/floorplan.ts`): два коридора
  («КОРИДОР» вверху и слева внизу), туалеты слева (у комнат 16/13) и справа
  (у комнат 2/1), **вход/выход** справа между правым туалетом и комнатами 2/3,
  лестницы справа внизу у комнаты 1.
- 16 аудиторий и количество ПК: Учебка — 4, Приёмная — 3, Учебная часть — 2,
  Дизайн — 18, RoboLab — 18, ItGrade — 18, WhisperArts — 18, Kyberhub — 23,
  WebCanape — 17, Конференц Зал — 1, Цифра — 17, BrandLab — 17, Ediweb — 17,
  Переговорная — 0, Coala — 19, Top — 19. Итого **211 ПК**.
- У плашек два режима: по умолчанию фон и рамка показывают статус
  («зелёный/жёлтый/красный»), переключатель «Статусы / Фирменные» включает
  фирменную заливку `brand_color_1`/`brand_color_2`. Статус всегда остаётся
  отдельной индикацией (рамка/точка/бейдж) и пересчитывается по-прежнему.

### `workstations`

| Поле | Тип (ориентир) | Зачем |
| --- | --- | --- |
| `qr_token` | `text unique not null` | Поиск ПК по QR |
| `specs` | `jsonb not null` | Паспорт железа для AI и отображения |
| `api_url` | `text null` | Статический адрес API/агента мониторинга; задаёт админ |
| `manual_status` | `text null` | Ручной статус `ok`/`warning`/`broken`; `null` — автоматически по заявкам |

Формат `specs`, который ожидает фронтенд и AI-адаптер:

```json
{
  "os": "Windows 11 Pro 23H2",
  "cpu": "Intel Core i5-12400",
  "ram_gb": 16,
  "disks": [
    { "drive": "C:", "model": "NVMe SSD", "capacity_gb": 256, "free_gb": 9 },
    { "drive": "D:", "model": "HDD", "capacity_gb": 500, "free_gb": 312 }
  ],
  "monitor": "Dell P2422H",
  "software": ["Microsoft Office 2021", "Visual Studio Code"],
  "notes": "Необязательное поле"
}
```

`pos_x`, `pos_y` — центры карточек ПК в процентах схемы (0–100). `status` —
итоговый статус (`manual_status ?? статус по открытым заявкам`), он
пересчитывается операциями с заявками; ручной статус администратора имеет
приоритет и не перезаписывается. `status_source` в API — `manual` или
`tickets`. Статус `warning`/`broken` — это «проблемный ПК» для цвета аудитории.
`label` уникален внутри аудитории. `api_url` может быть `http(s)://...`, IP или
`host:port`; пустое значение — `null`. Публичные ответы это поле не отдают.

Расстановка ПК в админке (`WorkstationPlanEditor`) сохраняется пакетно:
`PATCH /api/admin/workstations/positions` с телом
`{ "updates": [{ "id": 12, "pos_x": 35.5, "pos_y": 60, "label": "ПК у окна" }] }`.
Координаты — проценты (0–100), подписи обновляются в том же запросе. В
PostgreSQL это обычный `UPDATE workstations SET pos_x = ..., pos_y = ..., label = ...`
в одной транзакции; статус ПК не меняется.

### `tickets`

| Поле | Тип (ориентир) | Зачем |
| --- | --- | --- |
| `priority` | `text not null default 'normal'` | `normal` / `critical`; приходит из AI или формы |
| `ai_summary` | `text null` | Структурированное резюме для администратора |
| `ai_advice_shown` | `boolean not null default false` | Показывалась ли карточка самопомощи |
| `updated_at` | `timestamptz not null default now()` | Смена статуса и сортировка |

`ticket_workstations` остаётся join-таблицей. Пустой набор ПК допустим
(заявка на всю аудиторию).

### `attachments`

Поля из ТЗ: `id`, `ticket_id`, `file_url`, `file_type` (`image`/`video`).
Дополнительно API возвращает:

| Поле | Тип | Примечание |
| --- | --- | --- |
| `file_name` | `text` | Исходное имя; можно вывести из URL, если не хранить |
| `mime_type` | `text` | Можно определить по расширению |
| `size_bytes` | `bigint` | Можно отдавать `0`, если размер не хранится |

### `ticket_events` — история заявки

Нужна для блока «История заявки» и комментариев администратора. В API это
`Ticket.events`.

| Поле | Тип (ориентир) | Описание |
| --- | --- | --- |
| `id` | `bigint generated always as identity` | PK |
| `ticket_id` | `bigint not null references tickets(id) on delete cascade` | Заявка |
| `type` | `text not null` | `created` / `status_changed` |
| `from_status` / `to_status` | `text null` | Статусы до/после |
| `comment` | `text null` | Комментарий администратора, до 1000 символов |
| `actor_id` | `bigint null` | Автор события; для системных событий null |
| `actor_name` | `text not null` | Снимок ФИО на момент события |
| `actor_role` | `text not null` | `student` / `teacher` / `admin` / `system` |
| `created_at` | `timestamptz not null default now()` | Время |

Индекс: `(ticket_id, created_at, id)`. Комментарий и новое событие пишутся в той
же транзакции, что и `UPDATE tickets SET status = ...`.

### `audit_logs` — журнал действий

Журнал администратора не должен зависеть от жизни профиля: при удалении
пользователя записи аудита остаются.

| Поле | Тип (ориентир) | Описание |
| --- | --- | --- |
| `id` | `bigint generated always as identity` | PK |
| `actor_id` | `bigint null` | ID автора на момент действия |
| `actor_name` / `actor_role` | `text not null` | Снимок ФИО и роли |
| `action` | `text not null` | Код действия (`room.create`, `user.role.update`, ...) |
| `entity_type` | `text not null` | `room` / `workstation` / `ticket` / `user` / `profile` / `settings` |
| `entity_id` | `bigint null` | ID объекта, если применимо |
| `summary` | `text not null` | Человекочитаемое описание |
| `details` | `jsonb null` | Минимальные метаданные: было/стало, комментарий, список изменений |
| `created_at` | `timestamptz not null default now()` | Время |

Индексы: `(created_at desc, id desc)`, `(action)`, `(actor_id)`. Запись аудита
для мутирующих операций лучше выполнять в той же транзакции, что и само
действие; для удаления профиля важно сохранить снимок `actor_name`.
Фильтры API (`action`, `actor_id`, `from`, `to`, `query`) должны работать на
стороне БД.

### `prevented_tickets` — новая таблица для аналитики

Нужна для счётчика «предотвращено ИИ» и кнопки «Проблема решена».

| Поле | Тип (ориентир) | Описание |
| --- | --- | --- |
| `id` | `bigint generated always as identity` | PK |
| `author_id` | `bigint not null references users(id)` | Кто решил проблему |
| `room_id` | `bigint not null references rooms(id)` | Аудитория |
| `workstation_ids` | `bigint[]` / `jsonb` | ПК; можно вынести в join-таблицу |
| `ai_summary` | `text null` | Резюме совета |
| `created_at` | `timestamptz not null default now()` | Время |

Альтернатива без новой таблицы — записывать такие события в отдельную
аналитическую БД/лог; тогда `recordPrevented` в адаптере просто пишет туда.

### `system_settings` — новая таблица настроек

Одна строка (например, `id = 1`) или таблица ключ-значение:

| Поле | Тип (ориентир) | По умолчанию | Зачем |
| --- | --- | --- | --- |
| `yellow_threshold` | `int not null` | `1` | Проблемных ПК для жёлтого цвета |
| `red_threshold` | `int not null` | `3` | Проблемных ПК для красного цвета |
| `critical_forces_red` | `boolean not null` | `true` | Critical-заявка сразу делает аудиторию красной |
| `ai_analysis_enabled` | `boolean not null` | `true` | Включён ли ИИ-разбор перед заявкой |
| `map_refresh_seconds` | `int not null` | `30` | Период автообновления карты (10–600) |

API отдаёт их объектом `SystemSettings`; страница настроек — `/api/admin/settings`.

### Рекомендуемые индексы

Не являются частью кода, но API активно использует:

- `users(telegram_id)`, `users(max_id)`, при необходимости partial unique;
- `auth_tokens(token)` unique, частичный unique по `code` для pending;
- `rooms(number)` unique;
- `workstations(qr_token)` unique, `workstations(room_id)`,
  `workstations(room_id, label)` unique;
- `workstations(api_url)` — при необходимости поиска агента;
- `ticket_workstations(workstation_id)`, `(ticket_id)`;
- `tickets(status)`, `(room_id, status)`, `(author_id, created_at desc)`;
- `ticket_events(ticket_id, created_at, id)`;
- `audit_logs(created_at desc, id desc)`, `(action)`, `(actor_id)`;
- `prevented_tickets(author_id)`, `(room_id)`.

## Транзакции и алгоритмы

### `confirmAuth`

Должен выполняться атомарно:

1. Найти токен по UUID или по `code` + провайдеру, захватить строку
   (`SELECT ... FOR UPDATE`).
2. Проверить: провайдер, `status = pending`, `expires_at > now()`.
3. Разветвить по `purpose`:
   - `login` — найти пользователя по `telegram_id`/`max_id` (уникальный индекс);
     если его нет, создать; при гонке обработать unique violation и перечитать
     запись;
   - `link` — взять `link_user_id`, проверить, что у профиля ещё нет этого
     провайдера и что `telegram_id`/`max_id` не занят другим пользователем;
     привязать, не создавая нового пользователя.
4. Поставить `status = confirmed`, `user_id`, `confirmed_at` и вернуть цель
   операции.

Повторное подтверждение должно возвращать `TOKEN_ALREADY_USED`, а не создавать
второго пользователя. Уникальные индексы по `telegram_id`/`max_id` обязательны:
для link-подтверждения конфликт мессенджера — `MESSENGER_ALREADY_LINKED`.

### `createTicket`

В одной транзакции:

1. Вставить `tickets` (`status = new`).
2. Вставить событие `ticket_events` типа `created` с автором заявки.
3. Вставить связи `ticket_workstations`.
4. Вставить `attachments` с уже сохранёнными URL.
5. Пересчитать `workstations.status` для ПК из `workstation_ids` этой заявки,
   сохраняя ручные `manual_status`.

Файлы записываются сервисом до вызова репозитория; при ошибке вставки сервис
удаляет папку загрузки. Если хотите строгую атомарность файлов и БД, можно
сначала писать во временную папку, а после коммита переносить — текущий код
допускает такую доработку внутри `createTicket`.

### `updateTicketStatus`

В одной транзакции:

1. Обновить `tickets.status`, `updated_at`.
2. Вставить `ticket_events` `status_changed` с актором и комментарием
   (если он передан).
3. Пересчитать статусы ПК, указанных в `ticket_workstations` этой заявки:
   `status = manual_status ?? derived`. Ручной статус не перезаписывается.
4. Пересчитать `room_status_color` по состоянию ПК и открытым заявкам комнаты.
5. Для административной смены статуса записать `audit_logs` в той же
   транзакции.
6. Вернуть искомый `TicketStatusUpdate` (с полным `ticket`).

Так же пересчитываются ПК при `DELETE /api/tickets/:id`; удаление заявки
удаляет её `ticket_workstations`, `attachments` и локальные файлы.

Правила:

```text
open = status IN ('new', 'in_progress')

derived_workstation_status:
  broken  — есть open-заявка с priority = 'critical'
  warning — есть любая open-заявка
  ok      — иначе

workstation.status = COALESCE(manual_status, derived_workstation_status)

rooms.status_color:
  green   — open-заявок нет И проблемных ПК меньше yellow_threshold
  red     — (critical_forces_red И есть open-заявка с priority = 'critical')
            ИЛИ проблемных ПК >= red_threshold
  yellow  — иначе

проблемный ПК = workstation.status IN ('warning', 'broken')
пороги: yellow_threshold (default 1), red_threshold (default 3);
        у комнаты могут быть свои yellow_threshold/red_threshold;
        yellow_threshold не может быть больше red_threshold.
```

Важно: заявка может ссылаться на несколько ПК; при пересчёте статусов
используйте уникальные `workstation_id`. `rooms.status_color` можно вычислять на
чтении или кэшировать; API ожидает актуальное значение.

### `listTickets`

Возвращает отфильтрованный список и `meta`:

- для не-админа `author_id` жёстко подставляется сервисом из сессии;
- фильтр `search` ищет по номеру заявки, описанию, `ai_summary`, номеру
  аудитории, автору, группе и меткам ПК;
- `meta` считается по всем доступным пользователю заявкам **до** применения
  фильтров, `prevented` — по `prevented_tickets` (для админа — глобально).

## Авторизация и роли

- Сайт сам выдаёт JWT-cookie в `GET /api/auth/status` после того, как бот
  подтвердил токен. Боты JWT не видят и не должны его получать.
- Роль нового пользователя: `student` (или `admin` при ID из
  `ADMIN_TELEGRAM_IDS` / `ADMIN_MAX_IDS`). После анкеты пользователь может
  выбрать `student`/`teacher`.
- Повторная отправка кода: браузер вызывает `POST /api/auth/init` с
  `{ "provider": "telegram", "replace_token": "<старый токен>" }`. Сервер
  проверяет антиспам (не чаще раза в 30 секунд), удаляет/инвалидирует старый
  `pending`-токен и создаёт новый; старый код перестаёт работать в polling и
  подтверждении ботом. В PostgreSQL достаточно `DELETE FROM auth_tokens WHERE
  token = :replace_token` (или пометить `revoked_at`) до вставки нового.
- Привязка второго мессенджера: `POST /api/auth/link/init` создаёт токен с
  `purpose = link`; бот подтверждает его тем же `POST /api/auth/confirm`, но
  пользователь не создаётся, а мессенджер добавляется к `link_user_id`.
  `GET /api/auth/link/status` пускает только к токену своего профиля.
  На публичном сервере rate-limit `auth/init` — 12 запросов в минуту на IP,
  `auth/link/init` — 5 в минуту на пользователя.
- Мутирующие браузерные запросы должны иметь `Origin`/`Referer` своего сайта;
  иначе API отвечает `403 ORIGIN_MISMATCH`. Это не заменяет SameSite-cookie и
  внутренние ключи. Серверные боты ходят только в `/api/auth/confirm` и
  `/api/internal/*` с `X-Internal-Api-Key`; за Nginx нужно корректно передавать
  `Host`, `X-Forwarded-Proto` и `X-Forwarded-For`, иначе проверка Origin/лимиты
  будут работать по неверному адресу.
- Удаление профиля: `DELETE /api/users/me` (без ID в URL, только текущая
  сессия). Каскадно удаляются `tickets` пользователя, их `ticket_workstations`,
  `attachments` и файлы на диске (сервис получает список `file_url` из
  репозитория и вызывает `removeUploadUrls`), `prevented_tickets` и
  `auth_tokens` этого пользователя. После успеха cookie сессии очищается,
  клиент перенаправляется на `/login`. **Последнего администратора удалить
  нельзя** — репозиторий возвращает `409 CONFLICT`. В PostgreSQL выполняйте
  всё в одной транзакции с `FOREIGN KEY ... ON DELETE CASCADE` либо явными
  `DELETE` в правильном порядке.
- Админ-панель и `PATCH /api/tickets/:id` доступны только `role = admin`.
- `/api/admin/*` (комнаты, ПК, пользователи, настройки, статистика) и
  `DELETE /api/tickets/:id` также проверяют роль на сервере; остальным —
  `403 FORBIDDEN`. Страница `/admin` перенаправляет не-админа на `/map`.
- Опциональный `PATCH /api/internal/tickets/:id/status` ищет админа по
  `telegram_id`/`max_id` переданного провайдера.
- В БД достаточно хранить роли как `student`, `teacher`, `admin`. Если в вашей
  схеме `provider` называется `tg`, преобразуйте в адаптере:
  `telegram` ↔ `tg`.

## Боты

### Вход

Бот получает `auth_token` из диплинка/кода и вызывает:

```http
POST ${API_URL}/api/auth/confirm
X-Internal-Api-Key: ${INTERNAL_API_KEY}
Content-Type: application/json
```

Тело и ответ — в [`docs/API.md`](API.md). При `is_new_user: true` бот может
подсказать пользователю вернуться в браузер и заполнить профиль.
`API_URL` в Docker-сети — `http://web:3000`.

### Уведомления

Next.js отправляет на `TELEGRAM_BOT_NOTIFY_URL` и `MAX_BOT_NOTIFY_URL`
JSON-контракт из ТЗ (см. [`docs/API.md`](API.md#уведомление-ботов-о-новой-заявке)).
Запрос идёт после ответа пользователю через `after` из `next/server`, с
таймаутом 2.5 с; ошибка бота логируется и не отменяет заявку.

Локальная заглушка: если URL не заданы и включён `MOCK_AUTH_ENABLED=true`,
payload дописывается в `DATA_DIR/mock-notifications.jsonl`. Это позволяет
проверить формат уведомления без поднятых ботов; при реальных URL файл не
используется.

Боты должны принимать:

```http
POST /notify
X-Internal-Api-Key: ${INTERNAL_API_KEY}
Content-Type: application/json
```

### Inline-смена статуса

Бот вызывает `PATCH ${API_URL}/api/internal/tickets/:id/status` с
`X-Internal-Api-Key` и телом:

```json
{
  "status": "resolved",
  "provider": "telegram",
  "admin_messenger_id": "999888777",
  "comment": "Проверяю кабель"
}
```

`comment` необязателен, до 1000 символов; сохраняется в `ticket_events` и виден
автору.

## Qwen

Сейчас `POST /api/ai/analyze-ticket` вызывает
[`lib/ai/index.ts`](../lib/ai/index.ts), который использует
[`lib/ai/mock.ts`](../lib/ai/mock.ts). Замените только вызов заглушки на
OpenAI-совместимый запрос:

```http
POST ${QWEN_API_URL}
Authorization: Bearer ${QWEN_API_KEY}   # если сервер требует
Content-Type: application/json
```

Провайдер должен вернуть JSON-объект из ТЗ. Сервер:

- подставляет `raw_description`, `room.number` и `specs` выбранных ПК;
- не передаёт `api_url` ПК и не использует его в промпте;
- ждёт не дольше `AI_TIMEOUT_MS` (по ТЗ — 7000 мс);
- при ошибке/невалидном JSON отдаёт `AI_UNAVAILABLE`, а PWA предлагает
  отправить заявку без ИИ;
- проверяет `action`, `advice_steps` и `formatted_ticket.priority` (адаптеру
  стоит валидировать ответ строго, например по ручной проверке или zod,
  если он появится в вашей части).
Серверная настройка `ai_analysis_enabled` обязательна: при `false` эндпоинт
возвращает `403 AI_DISABLED`, даже если клиент не проверил флаг.

## Файлы, Nginx и PATH

- Приложение пишет в `DATA_DIR/uploads/tickets/<uuid>/<uuid>.<ext>` и
  возвращает относительный URL `/uploads/tickets/...`.
- В Docker `DATA_DIR` можно указать, например, `/app/.data`, а каталог
  `/app/.data/uploads` смонтировать в volume. Nginx может отдавать `/uploads/`
  напрямую из этого volume (так быстрее для видео), либо проксировать на
  Next.js.
- В JSON уведомлений URL становятся абсолютными через `APP_URL` (fallback —
  origin текущего запроса). Задайте `APP_URL` в production.
- Локальный обработчик `/uploads/[...path]` поддерживает `Range` для видео и
  защищён от path traversal.

## Окружение для Docker-сети (пример)

```env
APP_URL=https://support.academy.example
API_URL=http://web:3000
INTERNAL_API_KEY=<shared-secret>
JWT_SECRET=<long-random-secret>
SESSION_COOKIE_SECURE=true
TELEGRAM_BOT_NOTIFY_URL=http://tg-bot:3001/notify
MAX_BOT_NOTIFY_URL=http://max-bot:3002/notify
MOCK_AUTH_ENABLED=false
TELEGRAM_DEEPLINK_TEMPLATE=https://t.me/academy_bot?start={token}
MAX_DEEPLINK_TEMPLATE=https://max.ru/academy_bot?start={token}
```

## Ограничения текущей мок-реализации

- Локальная БД — файл `.data/mock-db.json`; один процесс, без горизонтального
  масштабирования.
- Rate-limit ИИ и auth-эндпоинтов — in-memory, сбрасывается при перезапуске.
  Для нескольких реплик замените на Redis/БД.
- Файлы локальные; в production их отдаёт Nginx.
- `/api/rooms` и QR-поиск намеренно публичны. Если требуется закрыть и их,
  добавьте `requireUser` в соответствующие route-обработчики; форматы ответов
  не изменятся.
- Привязка второго мессенджера реализована через `purpose = link` в
  `auth_tokens` (см. `confirmAuth`); в PostgreSQL эту ветку нужно повторить в
  транзакции с уникальными индексами по `telegram_id`/`max_id`.
- CSP с nonce требует динамического рендера страниц; в проекте используется
  `proxy.ts` + `headers()` в корневом layout. Это осознанная плата за строгий
  `script-src`.
- Локальный `npm run cleanup` удаляет просроченные `auth_tokens` и файлы старше
  24 часов без записей в БД. В production это задача планировщика/БД.

## Быстрая проверка после интеграции

1. `npm run typecheck`
2. `npm test` — правила статусов, миграция схемы, аудит, привязка аккаунтов.
3. `npm run seed:check` — целостность сида (16 аудиторий, 211 ПК).
4. `npm run build`
5. `npm run smoke` — самодостаточный smoke на временном `DATA_DIR`: API, роли,
   загрузка, ручные статусы, история, привязка, аудит, CSP/Origin.
6. Отдельно проверьте реальные сценарии ботов на `API_URL` и уведомления на
   `notify`-эндпоинты.
