<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->

## Проект «System Vizor Top» — контекст для следующего AI-агента

Этот раздел описывает проект, а не сгенерированные правила Next.js выше.

### Назначение и границы

- «System Vizor Top» — веб-сервис мониторинга неисправностей академии. Это **часть №2 ТЗ**:
  Next.js App Router, интерфейс и REST API.
- Вне зоны ответственности: SQL-миграции/сид PostgreSQL, Telegram- и Max-боты,
  сервер Qwen, Docker/Nginx/деплой. Для них в проекте есть контракты, моки и
  документация. Не меняйте их протоколы без согласования.
- Стек: Next.js 16, React 19, TypeScript strict, Tailwind CSS 4, PWA без Workbox,
  JWT на встроенных модулях Node.js. Единственная runtime-зависимость сверх
  стека — `html5-qrcode`. Не добавляйте UI-библиотеки и стейт-менеджеры.
- Язык интерфейса — русский. Приоритет — понятный, аккуратный продукт, а не
  только формальное выполнение ТЗ.

### Архитектура

- Данные идут через интерфейс `Repository` (`lib/server/db/repository.ts`).
  Сейчас подключена файловая мок-реализация с демо-данными (3-й этаж:
  16 аудиторий, 211 ПК, стартовые заявки). В мок-БД хранятся комнаты, ПК,
  `SystemSettings`, `ticket_events` и `audit_logs`; текущая схема — 4, сид — 8.
  Старые схемы (1–3) мигрируют при загрузке в `lib/server/db/store.ts` без
  потери пользователей и заявок. `config/floorplan.ts` и
  `config/workstations.ts` — только сид. Замена на PostgreSQL — новая
  реализация интерфейса.
- Контракты API — в `docs/API.md`, интеграция с PostgreSQL/ботами/Qwen — в
  `docs/INTEGRATION.md`.
- Вход: mock-бот для локальной разработки, `auth_token` на 5 минут, 6-значный
  код, polling, JWT в HttpOnly-cookie. `MOCK_AUTH_ENABLED=true` только локально.
  Есть rate-limit `auth/init` и привязка второго мессенджера через токены
  `purpose = link` (`/api/auth/link/init`, `/api/auth/link/status`).
- ИИ: `lib/ai/index.ts` — единая точка вызова, `lib/ai/mock.ts` — заглушка с
  контрактом `self_fix` / `create_ticket`, таймаутом и fallback.
- Профили: `/profile` (`app/(app)/profile/page.tsx`,
  `components/profile/ProfileExperience.tsx`) показывает ФИО, роль, группу,
  привязанные Telegram/Max, статистику и историю только своих заявок.
  `ProfileEditModal` меняет ФИО/группу, `LinkMessengerModal` привязывает второй
  мессенджер. Для администратора внизу встроена панель управления заявками.
  Публичного профиля по ID нет; страница требует сессию и помечена
  `force-dynamic`.
- Уведомления без URL ботов при `MOCK_AUTH_ENABLED=true` пишутся в
  `.data/mock-notifications.jsonl` (`lib/server/notifications.ts`).
- Расширенная админ-панель: `/admin` (`components/admin/AdminPanel.tsx`) с
  разделами «Заявки», «Аудитории», «Компьютеры», «Пользователи», «Настройки»,
  «Статистика», «Журнал». CRUD-API — `app/api/admin/**`, проверка `requireAdmin`
  на каждом маршруте. `PATCH /api/admin/settings` меняет пороги цветов,
  `ai_analysis_enabled` и `map_refresh_seconds`. У ПК есть `api_url` (только
  админ-API) и `manual_status` (ручной статус важнее статуса по заявкам).
- Админ перетаскивает ПК в режиме «Расстановка ПК»
  (`components/admin/WorkstationPlanEditor.tsx`); позиции и подписи
  сохраняются batch-запросом `PATCH /api/admin/workstations/positions`.
  Обычные пользователи видят расстановку без перетаскивания.
- Повторная отправка кода входа: `POST /api/auth/init` с `replace_token`
  инвалидирует старый токен; антиспам — 30 секунд (`AUTH_RESEND_COOLDOWN_SECONDS`).
- Удаление профиля: `DELETE /api/users/me` каскадно удаляет заявки, вложения
  (включая файлы), prevented-записи и auth_tokens, очищает cookie. Последний
  администратор удалиться не может (409). UI — в `ProfileExperience.tsx`.
- Удаление заявки — `DELETE /api/tickets/:id` (только админ), с очисткой
  вложений. `TicketDetailsModal` показывает историю (`ticket_events`),
  комментарий администратора, быстрые ссылки и «Открыть снова».
- Карта умеет искать аудиторию, масштабироваться (100–200 %), показывать
  целиком и подсказывать свайп на телефоне. Режим цветов «Статусы/Фирменные»
  хранится в `localStorage` (`academy-map-palette`); статус всегда виден рамкой
  и бейджем. Контраст фирменных цветов проверяется в админке.
- Статистика фильтруется по `days` и `room_id`; CSV выгружается на клиенте и не
  содержит персональных данных. Журнал аудита фильтруется на сервере по
  действию, дате, автору и тексту.
- Безопасность: `proxy.ts` выставляет CSP с nonce (`script-src` + строгий
  `strict-dynamic`), `X-Content-Type-Options`, `X-Frame-Options`,
  `Referrer-Policy`, `Permissions-Policy` и проверяет `Origin`/`Referer` у
  мутирующих браузерных запросов (`403 ORIGIN_MISMATCH`). Исключения —
  `/api/auth/confirm` и `/api/internal/*` с внутренним ключом. CSP с nonce
  требует динамического рендера, поэтому layout читает `headers()`.
- `auth/init`, `auth/link/init` и AI имеют in-memory rate-limit; это один
  инстанс. При горизонтальном масштабировании нужен Redis/БД.
- PWA: при обновлении Service Worker показывается баннер; при изменении
  offline-страницы/статики поднимайте `CACHE_NAME` в `public/sw.js`.
- Карта и схема класса — SVG и конфиги `config/floorplan.ts`,
  `config/workstations.ts`.

### Темы и UI-токены

- Тема хранится в `localStorage` под ключом `academy-theme`; значения `light` /
  `dark`. Если выбора нет, используется системная тема.
- Тема выставляется атрибутом `data-theme` на `<html>`. До первой отрисовки её
  ставит inline-скрипт в `<head>` (`app/layout.tsx`), чтобы не было вспышки.
  `ThemeProvider` (`components/theme/ThemeProvider.tsx`) синхронизирует
  состояние, системную тему и другие вкладки.
- Переключатель — `components/theme/ThemeToggle.tsx`; он есть на входе,
  onboarding, в `AppShell` и на служебных экранах.
- Визуальный стиль — строгий академический: PT Serif в заголовках (переменная
  `--font-pt-serif` / утилита `font-display`), Inter в тексте, сине-серая
  палитра `brand` (#1f3a5f), тонкие рамки, радиусы 8–12px. Не возвращайте
  неоновые градиенты, большие blur-круги и «стеклянные» карточки.
- Семантические токены и тёмные переопределения — в `app/globals.css`.
  Для новых элементов используйте `bg-surface`, `bg-paper`, `bg-cream`,
  `text-ink`, `text-muted`, `border-line`, `bg-night` (тёмные акцентные панели),
  `bg-brand-solid` (заливка под белым текстом), `text-brand-ink` (текст на
  brand-soft). Не используйте `bg-white`/`bg-ink` для поверхностей: они не
  переключатся с темой. Исключение — полупрозрачные слои на заведомо тёмных
  панелях (`bg-white/10` и т.п.).
- Цвета SVG-схем — в CSS-переменных `--blueprint-*`, `--plan-*`, `--room-*`;
  не возвращайте туда жёсткие `#fff`/`rgba(...)`.
- Тёмная тема проверялась по контрасту статусов, карты, формы, модалок, админки
  и PWA-экранов. Перед UI-изменениями проверяйте обе темы.

### Команды и проверки

```bash
npm install
npm run setup:local     # создаёт .env.local, не перезаписывает существующий
npm run dev
npm run typecheck
npm test
npm run seed:check
npm run build
npm run smoke           # самодостаточный: временный сервер и DATA_DIR
npm run cleanup         # просроченные токены и файлы без ссылок
npm run lan:info
```

- `.env.local`, `.data`, `.next`, `node_modules`, загрузки — в `.gitignore`.
  Не печатайте и не коммитьте секреты.
- `npm run smoke` не требует ручного сервера и не меняет `.data`;
  `npm run smoke:api` — live-вариант для уже запущенного сервера (меняет его
  данные).
- Браузерная проверка ранее выполнялась через Playwright + Edge, а после
  последних изменений — через headless Edge/CDP: CSP, карта (поиск, палитра,
  масштаб, мобильная подсказка), админ-статистика, профиль, привязка Max, дубль
  заявки, история, offline-fallback и баннер обновления Service Worker.
  Playwright в зависимости не входит.
- Страницы и API — App Router. Полезные документы Next.js 16 лежат в
  `node_modules/next/dist/docs/`; особенно
  `app/guides/preventing-flash-before-hydration.md`.

### Документация и текущее состояние

- `README.md` — обзор, запуск, скриншоты, ограничения.
- `docs/API.md` — REST-контракты и коды ошибок.
- `docs/openapi.yaml` — машиночитаемая спецификация OpenAPI.
- `docs/INTEGRATION.md` — PostgreSQL, боты, Qwen.
- `docs/LAN.md` — доступ с ПК колледжа, HTTPS/Nginx и почему автоматический
  мониторинг всех ПК — отдельный модуль.
- `STATUS.docx` — статус проекта простыми словами: что готово, что не сделано
  и отдельный список всех заглушек с местами замены.
- Тема, LAN-скрипты и документация реализованы; PWA с баннером обновления, QR,
  ИИ-fallback, админка, статистика с CSV, журнал аудита, редактирование профиля
  и привязка второго мессенджера работают. Статус ПК формируется по заявкам и
  ручным статусам администратора; `api_url` только в админ-API и не уходит в
  AI. Подключение к ПК по сети в часть №2 не входит.
- GitHub: `https://github.com/Holzzzzz/academy-support-web` (владелец Holzzzzz).
  Публикация должна выполняться без хардкода токенов.

### Правила работы

- Не удаляйте управляемые блоки Next.js в этом файле: `next dev`/`next build`
  перезаписывает их; добавляйте свой текст только вне маркеров.
- Не сканируйте и не контролируйте произвольные компьютеры колледжа без
  отдельного согласования: это вне части №2 и потенциально нарушает ИБ.
- После изменений обновляйте затронутые документы и проверяйте,
  что `.env.local`/`.data` не попали в Git.
