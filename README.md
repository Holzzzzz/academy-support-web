# Кампус — сервис неисправностей академии

**Веб-сервис Next.js: Frontend + API (часть №2 ТЗ).**

Студент или преподаватель открывает карту корпуса, выбирает аудиторию и один
или несколько компьютеров, описывает проблему, прикрепляет фото и видео.
ИИ-помощник предлагает решение на месте или сразу передаёт заявку
администратору. Администратор видит очередь, вложения, меняет статус заявки —
и цвет аудитории на карте пересчитывается автоматически.

<p align="center">
  <img src="docs/screenshots/login.webp" alt="Экран входа" width="49%">
  <img src="docs/screenshots/map.webp" alt="Интерактивная карта аудиторий" width="49%">
</p>

## Что уже работает

- Вход через Telegram или Max: временный `auth_token` на 5 минут, 6-значный код,
  подтверждение ботом, polling, JWT-сессия в HttpOnly-cookie.
- Первый вход: форма дозаполнения — имя, фамилия, роль, группа для студента.
- Карта этажа: SVG-схема + интерактивные комнаты, цвет по числу открытых заявок
  и приоритету (зелёный / жёлтый / красный).
- Схема аудитории: расстановка ПК из конфига/API, мультивыбор, статусы ПК.
- Заявка: описание, до 5 фото (JPG/PNG/WebP), одно видео (MP4/MOV до 50 МБ),
  предпросмотр, drag’n’drop, камера телефона через `capture="environment"`.
- ИИ-помощник: два сценария (`self_fix` и `create_ticket`), модальная карточка
  самопомощи, автоматическая отправка заявки с `ai_summary` и приоритетом,
  fallback без ИИ при недоступности.
- QR-сканер камерой (html5-qrcode) с ручным вводом кода как запасным способом.
- PWA: manifest, иконки, Service Worker, offline-страница, установка на телефон.
- «Мои заявки»: история, фильтры, карточки, просмотр вложений.
- Админ-панель: все заявки, фильтры по статусу/аудитории/приоритету, поиск,
  смена статуса, фото/видео, полноэкранный просмотр фото, AI-резюме.
- REST API из раздела №2 ТЗ + внутренние эндпоинты для ботов и опциональная
  смена статуса из inline-кнопки.
- Локальный мок-бот для проверки входа и мок-данные (4 аудитории, 48 ПК,
  демо-заявки, счётчик предотвращённых заявок).

<p align="center">
  <img src="docs/screenshots/room.webp" alt="Схема класса и форма заявки" width="49%">
  <img src="docs/screenshots/ai-advice.webp" alt="Совет ИИ-помощника" width="49%">
</p>

## Стек

Строго по ТЗ, без UI-библиотек и стейт-менеджеров:

- Next.js 16 (App Router), React 19, TypeScript (strict)
- Tailwind CSS 4
- `html5-qrcode` — единственная runtime-зависимость сверх стека, для сканера QR
- JWT (HS256), cookie-сессии и проверка файлов — на встроенных модулях Node.js
- PWA: собственный `manifest.json` и Service Worker без Workbox

## Быстрый старт

Нужен Node.js 20.9+ (проверено на Node 24).

```bash
npm install
npm run setup:local
npm run dev
```

Откройте [http://localhost:3000](http://localhost:3000).

`npm run setup:local` создаёт `.env.local` со случайными `INTERNAL_API_KEY` и
`JWT_SECRET` и включает локальный мок-бот. Скрипт не перезаписывает уже
существующий `.env.local` и не печатает секреты в консоль.

Если `.env.local` уже есть, скопируйте `.env.example` и заполните значения
вручную. Для локального входа без ботов установите `MOCK_AUTH_ENABLED=true`.

### Локальный вход

1. Нажмите «Войти через Telegram» или «Войти через Max».
2. На экране появится 6-значный код и блок «Локальный режим».
3. Нажмите «Как пользователь» — новый пользователь пройдёт форму
   дозаполнения, затем попадёт на карту.
4. Нажмите «Как админ» — откроется админ-панель с демо-заявками.

> `MOCK_AUTH_ENABLED=true` — только для локальной разработки и тестов.
> На публичном сервере обязательно `false`, иначе любой сможет войти
> администратором через локальную кнопку.

Если боты уже подключены, оставьте `MOCK_AUTH_ENABLED=false`, заполните
`TELEGRAM_DEEPLINK_TEMPLATE` / `MAX_DEEPLINK_TEMPLATE`, `TELEGRAM_BOT_NOTIFY_URL` /
`MAX_BOT_NOTIFY_URL` и `INTERNAL_API_KEY`.

### Production-сборка и PWA

```bash
npm run build
npm start
```

Service Worker регистрируется в production-сборке. Для установки PWA и доступа
к камере на телефоне нужен HTTPS (или `localhost`). В локальной сети без HTTPS
камера и Service Worker браузером не включатся — это ограничение браузера, а не
приложения. Для dev-режима можно включить `NEXT_PUBLIC_SW_IN_DEV=true`.

## Скриншоты

<p align="center">
  <img src="docs/screenshots/admin.webp" alt="Админ-панель" width="46%">
  <img src="docs/screenshots/mobile-map.webp" alt="Карта на телефоне" width="25%">
  <img src="docs/screenshots/mobile-admin.webp" alt="Админ-панель на телефоне" width="25%">
</p>

Все скриншоты сделаны на локальных демо-данных.

## Переменные окружения

Полный список — в [`.env.example`](.env.example). Файл не содержит секретов.

| Переменная | Обязательна | Назначение | Локально / пример |
| --- | --- | --- | --- |
| `APP_URL` | для ссылок в уведомлениях | Публичный URL сервиса | `http://localhost:3000` |
| `API_URL` | для ботов | Внутренний адрес Next.js, доступный ботам (в Docker — `http://web:3000`) | `http://localhost:3000` |
| `INTERNAL_API_KEY` | да | Ключ для `X-Internal-Api-Key`; минимум 16 символов | случайная строка |
| `JWT_SECRET` | да | Подпись JWT-сессий; минимум 32 символа | случайная строка |
| `SESSION_TTL_DAYS` | нет | Срок жизни cookie-сессии | `7` |
| `SESSION_COOKIE_SECURE` | для HTTPS | Ставить `true` только за HTTPS | `false` |
| `TELEGRAM_DEEPLINK_TEMPLATE` | для реального входа | Шаблон диплинка с `{token}` | `https://t.me/bot?start={token}` |
| `MAX_DEEPLINK_TEMPLATE` | для реального входа | Шаблон диплинка Max с `{token}` | `https://max.ru/bot?start={token}` |
| `TELEGRAM_BOT_NOTIFY_URL` | для уведомлений | URL `/notify` Telegram-бота | `http://tg-bot:3001/notify` |
| `MAX_BOT_NOTIFY_URL` | для уведомлений | URL `/notify` Max-бота | `http://max-bot:3002/notify` |
| `ADMIN_TELEGRAM_IDS` | нет | ID админов Telegram через запятую; новый пользователь с таким ID получает роль `admin` | — |
| `ADMIN_MAX_IDS` | нет | ID админов Max через запятую | — |
| `MOCK_AUTH_ENABLED` | нет | Локальный мок-бот входа. На проде — `false` | `true` только локально |
| `AI_MOCK_DELAY_MS` | нет | Задержка AI-заглушки для проверки загрузки | `700` |
| `AI_MOCK_MODE` | нет | `success` или `error` — проверка fallback | `success` |
| `AI_TIMEOUT_MS` | нет | Таймаут AI-провайдера, мс (в ТЗ — 7000) | `7000` |
| `DATA_DIR` | нет | Каталог локальной мок-БД и загрузок | `.data` |
| `NEXT_PUBLIC_SW_IN_DEV` | нет | Регистрировать Service Worker и в `next dev` | `false` |

Резервные переменные для будущего Qwen (`QWEN_API_URL`, `QWEN_MODEL`)
закомментированы в `.env.example`; сейчас используется заглушка.

## Локальные данные и лимиты

- Мок-БД: `.data/mock-db.json`; загруженные файлы: `.data/uploads/tickets/...`.
  Оба каталога в `.gitignore`.
- Сброс демо-данных: остановить сервер, удалить `.data`, запустить снова.
- Лимиты: до 5 фото (JPG/PNG/WebP, до 10 МБ каждое), одно видео (MP4/MOV,
  до 50 МБ). Проверяются и на клиенте, и на сервере; сервер дополнительно
  проверяет сигнатуру файла.
- Демо-данные: аудитории 201–204 по 12 ПК, 4 стартовые заявки и 5
  предотвращённых обращений.
- `npm run smoke` проверяет API на запущенном сервере и **меняет** локальную
  мок-БД. Не запускайте его против реальной базы.

## Структура проекта

```text
app/
  (app)/                  защищённые страницы: карта, аудитория, заявки, админка
  api/                    REST API из ТЗ + внутренние эндпоинты
  login/                  экран входа
  onboarding/             форма дозаполнения
  offline/                офлайн-страница PWA
  uploads/[...path]/      локальная отдача загруженных файлов (в прод — Nginx)
components/
  auth/                   вход, onboarding, выход
  map/                    карта этажа
  qr/                     сканер QR
  room/                   схема класса, файлы, ИИ-совет, результат заявки
  tickets/                карточки, детали, медиагалерея
  admin/                  очередь заявок и смена статусов
  layout/                 защищённая оболочка и навигация
  pwa/                    регистрация Service Worker
  ui/                     дизайн-система и иконки
config/
  floorplan.ts            комнаты, этажи, координаты (главный конфиг схемы)
  workstations.ts         сид ПК, QR-токены, паспорта железа
lib/
  ai/                     mock.ts + единая точка замены на Qwen
  client/                 fetch, XHR-загрузка, QR-парсер, хук файлов
  domain/                 правила статусов и пользователей
  files/                  общие клиент/серверные лимиты файлов
  server/                 репозиторий, авторизация, JWT, загрузки, уведомления
  types.ts                доменные и API-типы
public/
  manifest.json, sw.js, icons/
scripts/
  setup-local.mjs         генерация .env.local
  api-smoke.mjs           smoke-тест API
docs/
  API.md                  контракты всех эндпоинтов
  INTEGRATION.md          интеграция с PostgreSQL, ботами и Qwen
```

## Как подставить свою схему этажа

Карта полностью управляется файлами конфигурации — компоненты менять не нужно.

1. **`config/floorplan.ts`** — этажи, комнаты, `number`, `title`, `icon`,
   `specs_profile` и геометрия в процентах (`svg_coords`: `x`, `y`, `w`, `h`).
2. **`config/workstations.ts`** — сид ПК для мок-БД: `pos_x`, `pos_y` (центр
   карточки в процентах), метки `PC-01…`, `qr_token` и паспорта железа.
3. Если реальные комнаты и ПК приходят из PostgreSQL, синхронизируйте
   `rooms.number`, `rooms.id` и `workstations.pos_x/pos_y` с конфигом. Карта
   ищет комнату по номеру, а схему класса строит по координатам из API.

Иконки комнат: `code`, `terminal`, `network`, `cpu`. При необходимости
добавьте свои в `components/map/FloorPlan.tsx`.

## Как заменить AI-заглушку на Qwen

1. Заглушка: [`lib/ai/mock.ts`](lib/ai/mock.ts).
2. Единая точка вызова и таймаут: [`lib/ai/index.ts`](lib/ai/index.ts).
3. Реальный провайдер должен вернуть тот же объект:

```json
{
  "action": "self_fix",
  "advice_title": "Название возможной причины",
  "advice_steps": ["Шаг 1", "Шаг 2"],
  "formatted_ticket": {
    "summary": "Короткая техническая формулировка",
    "priority": "normal"
  }
}
```

Замените только вызов `analyzeTicketWithMock(...)` в `lib/ai/index.ts` на
HTTP-запрос к OpenAI-совместимому `/v1/chat/completions`. Таймаут 7 секунд,
JSON-валидация ответа и fallback-сценарий уже заложены в API и интерфейсе.

`POST /api/ai/analyze-ticket` при успехе возвращает **чистый объект этого
контракта**, без обёртки `success/data` — как в ТЗ. Ошибки остаются в едином
формате `success:false`.

## API

Полные контракты, примеры запросов и коды ошибок — в [`docs/API.md`](docs/API.md).

| Метод | Путь | Доступ | Назначение |
| --- | --- | --- | --- |
| `POST` | `/api/auth/init` | публичный | Временный `auth_token` (5 минут) + 6-значный код |
| `POST` | `/api/auth/confirm` | `X-Internal-Api-Key` | Подтверждение входа ботом |
| `GET` | `/api/auth/status` | публичный по токену | Polling; при подтверждении выдаёт JWT-cookie |
| `POST` | `/api/auth/logout` | cookie | Выход |
| `GET` / `PATCH` | `/api/users/me` | сессия | Профиль и дозаполнение |
| `GET` | `/api/rooms`, `/api/rooms/:id` | публичный | Комнаты, статусы, ПК |
| `GET` | `/api/workstations/by-qr/:qr_token` | публичный | Поиск аудитории и ПК по QR |
| `POST` | `/api/ai/analyze-ticket` | сессия | ИИ-рекомендация (JSON из ТЗ) |
| `GET` | `/api/tickets` | сессия | Свои заявки; для админа — все |
| `POST` | `/api/tickets` | сессия, multipart | Создание заявки с файлами |
| `GET` | `/api/tickets/:id` | сессия | Заявка (своя или админу) |
| `PATCH` | `/api/tickets/:id` | админ | Смена статуса и пересчёт цветов |
| `POST` | `/api/tickets/prevented` | сессия | Учёт заявки, предотвращённой ИИ |
| `PATCH` | `/api/internal/tickets/:id/status` | `X-Internal-Api-Key` | Опциональная смена статуса из бота |

Внутренние сервисные адреса не захардкожены: адрес Next.js для ботов — `API_URL`,
URL ботов — `TELEGRAM_BOT_NOTIFY_URL` / `MAX_BOT_NOTIFY_URL`, ключ —
`INTERNAL_API_KEY`. Уведомления отправляются после сохранения заявки и не
отменяют её создание при ошибке доставки.

Без сессии `POST /api/tickets` всегда возвращает `401 Unauthorized` — проверка
идёт до чтения тела запроса. Остальные ошибки используют единый формат:

```json
{
  "success": false,
  "error": {
    "code": "TOKEN_EXPIRED",
    "message": "Срок действия токена авторизации истёк."
  }
}
```

## PWA

- [`public/manifest.json`](public/manifest.json): `display: standalone`,
  `start_url: /`, тема, иконки 192/512 + maskable, ярлыки «Карта» и «Заявки».
- [`public/sw.js`](public/sw.js): кэширует только статику и offline-страницу;
  HTML-страницы, API, заявки и `/uploads` не кэшируются.
- [`app/offline/page.tsx`](app/offline/page.tsx): аккуратный офлайн-экран.
- Регистрация Service Worker — в `components/pwa/ServiceWorkerRegistration.tsx`.
- Установка: меню браузера → «Установить приложение» (Chrome/Edge/Android).
  На iOS — «Поделиться» → «На экран „Домой“».

## Интеграция с PostgreSQL и другими сервисами

Вся работа с данными идёт через интерфейс `Repository` в
[`lib/server/db/repository.ts`](lib/server/db/repository.ts). Сейчас подключена
файловая мок-реализация; замена на PostgreSQL — это новая реализация интерфейса
и одна строка в [`lib/server/db/index.ts`](lib/server/db/index.ts).

Подробный чек-лист полей, транзакций и контрактов — в
[`docs/INTEGRATION.md`](docs/INTEGRATION.md). Там перечислены дополнительные
поля, которые нужны именно части №2 (QR-токены, паспорта ПК, приоритет и
AI-резюме заявки, счётчик предотвращённых заявок).

## Безопасность

- Секреты — только в `.env.local` / переменных окружения; `.env*` в
  `.gitignore`, кроме `.env.example`. Токены GitHub и ключи ботов в коде
  отсутствуют.
- JWT подписывается HS256, проверяется срок и подпись; cookie — `HttpOnly`,
  `SameSite=Lax`, `Secure` — по флагу окружения.
- Внутренние эндпоинты сравнивают `X-Internal-Api-Key` за постоянное время.
- `auth_token` живёт 5 минут; подтверждённый токен даёт сессию только в течение
  короткого grace-окна после истечения. Повторное подтверждение —
  `TOKEN_ALREADY_USED`.
- Файлы: лимиты количества/размера, белый список типов, проверка magic bytes,
  случайные имена, защита от path traversal, `X-Content-Type-Options: nosniff`.
- ИИ-прокси защищён JWT и простым rate-limit (30 запросов/минуту на пользователя
  в рамках одного инстанса).
- Загрузки и API не попадают в кэш Service Worker.

## Что не входит в эту часть ТЗ

- SQL-миграции и сид PostgreSQL — подключаются через `Repository`.
- Telegram-бот и Max-бот — этот проект реализует их сторону контракта:
  `POST /api/auth/confirm`, `POST /notify`-payload и опциональный
  `PATCH /api/internal/tickets/:id/status`.
- Реальный сервер Qwen — заменяется в одном месте (`lib/ai/index.ts`).
- Docker/Nginx/деплой на Debian — в production-сборке Next.js и `uploads`
  можно отдавать через Nginx; локальный обработчик `/uploads` оставлен для
  разработки.

## Проверка

```bash
npm run typecheck
npm run build
npm run smoke   # при запущенном сервере и MOCK_AUTH_ENABLED=true
```

`npm run smoke` проверяет: `401` без авторизации, авторизацию, AI-контракт,
загрузку файла, ограничения типов, доступ по ролям, пересчёт цветов
`green → yellow → red → yellow → green`.

Дополнительно вручную проверены: PWA-манифест, Service Worker и offline-fallback,
реальное декодирование QR камерой (через тестовый видеопоток), работа на
мобильном viewport 390px, полноэкранный просмотр фото, fallback при недоступном
ИИ, доставка уведомления на тестовый `notify`-эндпоинт и rate-limit AI-прокси.
