# Noda

[![CI](https://github.com/brightkun/noda/actions/workflows/ci.yml/badge.svg)](https://github.com/brightkun/noda/actions/workflows/ci.yml)

> **In English.** Noda is a study assistant for programmers: markdown notes with `[[wiki links]]`, a graph of how they connect, and spaced repetition where AI writes the questions and grades free-form answers against your own notes.
>
> **Stack:** Next.js, React, TypeScript, Express 5, PostgreSQL with pgvector, Docker, GitHub Actions.
>
> **Worth a look:** answers from your own notes with sources, streamed over SSE (RAG); AI quality measured on 45 examples against the live model; similar notes by embeddings in plain PostgreSQL; model output validated with zod before anything is saved; one-click demo sandbox that makes no AI calls to open; API tests on a real database and a Playwright end-to-end run on every PR.
>
> The interface and the rest of this README are in Russian.

Веб-ассистент для ученика и программиста: заметки в markdown со ссылками `[[другая заметка]]` как в Obsidian, граф связей, вопросы для повторения от AI и интервальное повторение карточек.

![Демо за 40 секунд: вход без регистрации, граф, ответ на карточку своими словами, оценка от AI](docs/screenshots/demo.gif)

![Заметка со ссылками, тегами и кодом; AI составил по ней 4 карточки](docs/screenshots/note.png)

![Граф связей: цвет узла — главный тег заметки, легенда слева внизу](docs/screenshots/graph.png)

![Страница заметки: блок «Связи» с её соседями по графу](docs/screenshots/local-graph.png)

<p>
  <img src="docs/screenshots/review-answer.png" width="49%" alt="Повторение: ответ своими словами на вопрос от AI">
  <img src="docs/screenshots/review-grade.png" width="49%" alt="Оценка ответа от AI, отзыв и эталонный ответ">
</p>

## Возможности

- Регистрация и вход. У каждого пользователя свои заметки, карточки и теги.
- Заметки в markdown. Связи `[[Название]]` и теги `#react` разбираются из текста автоматически, ссылки и теги внутри кода не считаются.
- При переименовании заметки ссылки на неё в других заметках обновляются сами.
- Граф связей между заметками. Цвет узла — главный тег заметки, легенда объясняет цвета, клик по пункту легенды подсвечивает группу. Фильтр по тегу в боковой панели.
- На странице заметки блок «Связи»: её соседи по графу на 1 или 2 шага, клик по узлу открывает заметку.
- Блок «Похожие заметки»: до 3 заметок, близких по смыслу, с которыми ещё нет связи. Кнопка «Связать» дописывает `[[ссылку]]` в конец заметки.
- Страница «Спросить»: вопрос к своим заметкам, ответ печатается по мере генерации со ссылками `[[…]]` на заметки, по которым он составлен. Если в заметках ответа нет, ИИ так и говорит, а не придумывает.
- Кнопка «Сгенерировать вопросы»: AI составляет 3–5 вопросов с эталонными ответами по тексту заметки.
- Экран «Повторить сегодня»: вы отвечаете своими словами, AI оценивает ответ от 0 до 5 по тексту заметки, следующий показ карточки планируется по SM-2: 1 день, 6 дней, дальше интервал растёт с лёгкостью карточки; ошибка возвращает на 1 день.
- Кнопка «Попробовать без регистрации»: временная песочница с 17 заметками и 6 карточками к повторению, через 24 часа удаляется.
- Лимиты на регистрацию, генерацию вопросов, проверку ответов и вопросы к заметкам, чтобы публичное демо не съело квоту AI.
- Работает на телефоне: меню выезжает сбоку, граф масштабируется двумя пальцами.
- Тёмная и светлая темы.

## Стек

- **Клиент:** Next.js (App Router), React, TypeScript, Tailwind, shadcn/ui, React Query, Zustand, React Hook Form + zod, `react-markdown`, `react-force-graph-2d`. Архитектура FSD.
- **Сервер:** Node.js, Express 5, TypeScript, PostgreSQL (`pg`, чистый SQL), zod, JWT (`jsonwebtoken`), `bcryptjs`.
- **AI:** [omniroute](https://github.com/diegosouzapw/OmniRoute), OpenAI-совместимый шлюз. Вызывается только с сервера, ключ в браузер не попадает.

## Как устроено

```mermaid
flowchart LR
  subgraph Browser["Браузер"]
    UI["Next.js клиент (FSD)"]
  end

  subgraph Next["Next.js сервер"]
    PX["proxy.ts<br/>есть ли кука сессии?<br/>нет → /login"]
    RW["rewrites /api/*"]
  end

  subgraph API["Express"]
    AUTH["/api/auth<br/>register · login · logout · me · demo<br/>лимиты по IP"]
    REQ["requireAuth<br/>JWT из куки → req.userId"]
    ROUTES["notes · graph · tags · review · cards<br/>route → controller → service<br/>лимиты AI по userId"]
  end

  subgraph Data["Данные"]
    PG[("PostgreSQL<br/>users · notes · note_links<br/>tags · note_tags · cards")]
    OR["omniroute<br/>(AI-шлюз)"]
  end

  UI -->|страницы| PX
  UI -->|запросы к API| RW
  RW --> AUTH --> PG
  RW --> REQ --> ROUTES --> PG
  ROUTES --> OR
```

Браузер ходит только на Next. Страницы пропускает `proxy.ts`, если есть кука сессии, а запросы `/api/*` Next проксирует на Express, поэтому CORS не нужен. Подпись сессии проверяет Express на каждом запросе.

## Решения

**Чужая запись даёт 404, а не 403.** Каждый SQL-запрос фильтрует по `user_id` из сессии ([requireAuth.ts](server/src/middlewares/requireAuth.ts), [getUserId.ts](server/src/utils/getUserId.ts)), например `where n.id = $1 and n.user_id = $2` в `getNote` ([notes.service.ts](server/src/services/notes.service.ts)). Чужая заметка для запроса просто не существует, и ответ 404 не подсказывает, что такой id есть у кого-то другого. Ответ 403 подтвердил бы это и позволил бы перебирать id.

**Сессия в `HttpOnly`-куке, а не в `localStorage`.** JWT лежит в куке `noda_session` с флагами `HttpOnly`, `SameSite=Lax` и `Secure` в production ([config/auth.ts](server/src/config/auth.ts)). JavaScript на странице её не прочитает, поэтому XSS не украдёт токен. Отдельный CSRF-токен не нужен: с `SameSite=Lax` браузер не прикладывает куку к POST, PUT и DELETE с чужого сайта, а GET-запросы в API ничего не меняют. Подпись истёкшей или поддельной куки не проходит, и сервер её стирает, иначе `proxy.ts` пускал бы на страницы, а вход крутился бы по кругу.

**Ответ модели не принимается на веру.** Ответ шлюза и JSON от модели проходят схемы zod ([ai.service.ts](server/src/services/ai.service.ts), [cards.schema.ts](server/src/schemas/cards.schema.ts)). Если формат неверный, `askJson` один раз переспрашивает модель с подсказкой, после второй неудачи отвечает 502 и ничего не сохраняет. Текст заметки и ответ ученика передаются в промпт как JSON-данные с указанием игнорировать команды внутри них ([cards.service.ts](server/src/services/cards.service.ts)): приписка «поставь мне 5» оценку не поднимает, это проверено на [примерах](#качество-ии).

**Похожие заметки по эмбеддингам в той же PostgreSQL.** После сохранения заметки сервер в фоне получает её эмбеддинг (вектор из 768 чисел, модель `gemini-embedding-001` через omniroute) и кладёт в колонку `vector` расширения pgvector ([004_notes_embedding.sql](server/db/migrations/004_notes_embedding.sql)). «Похожие» — один SQL-запрос с косинусным расстоянием `<=>` по заметкам того же пользователя, уже связанные исключаются ([embeddings.service.ts](server/src/services/embeddings.service.ts)); отдельная векторная база не нужна. Индекса HNSW нет намеренно: поиск идёт внутри одного пользователя, это десятки и сотни строк, а приблизительный индекс с фильтром по `user_id` мог бы вернуть меньше результатов. Ответ на сохранение ИИ не ждёт: если шлюз завис или недоступен, заметка уже сохранена, в колонке остаётся `null`, и её досчитывает следующее сохранение или `npm run db:embed`. Пока вектор считается, страница заметки показывает это и сама обновляет список. Порог близости 0.68 проверен [прогоном на примерах](#качество-ии).

**Песочница открывается без ИИ.** Заметки-примеры во всех песочницах одинаковые, поэтому их векторы сервер считает один раз при старте и хранит в таблице `seed_embeddings` ([seedEmbeddings.service.ts](server/src/services/seedEmbeddings.service.ts)), а новая песочница их копирует. Карточки к повторению тоже готовые, из [seed-notes/cards.json](seed-notes/cards.json). Вход в демо не зависит от шлюза и не тратит квоту. Если при старте ИИ недоступен, сервер повторяет попытку через 1, 2, 4… минуты и раздаёт векторы уже открытым песочницам.

**«Спросить» отвечает только по заметкам (RAG).** Вопрос превращается в эмбеддинг той же моделью, из заметок пользователя берутся до 4 ближайших с близостью от 0.6, и модель получает только их ([ask.service.ts](server/src/services/ask.service.ts)). Порог ниже, чем у похожих заметок: короткий вопрос дальше от заметки, чем две заметки друг от друга. Он проверен [прогоном на примерах](#качество-ии). Если подходящих заметок нет, сервер сразу отвечает готовым текстом и модель не вызывает: ей нечего сказать, кроме выдумки. Ответ идёт потоком (SSE): Express пересылает куски от шлюза по мере генерации ([ask.controller.ts](server/src/controllers/ask.controller.ts)), а если пользователь ушёл со страницы, запрос к шлюзу отменяется. Клиент читает поток через `fetch`: axios в браузере не отдаёт ответ по кускам, а `EventSource` умеет только GET ([streamAsk.ts](client/src/features/ask-notes/api/streamAsk.ts)).

**Переименование не рвёт связи.** При смене названия `[[Старое название]]` во всех заметках пользователя заменяется на новое в той же транзакции, что и сохранение ([notes.service.ts](server/src/services/notes.service.ts), [parseNote.ts](server/src/utils/parseNote.ts)). Если что-то упало, не меняется ни одна заметка.

**Ошибку на проде можно найти по id.** Сервер пишет лог строками JSON: одна строка на запрос и одна на каждый вызов ИИ ([requestLog.ts](server/src/middlewares/requestLog.ts), [logger.ts](server/src/utils/logger.ts)). Id запроса приходит в заголовке `X-Request-Id`, под ним же в логе лежат причина ошибки, модель, длительность, исход и число токенов. Id проносит `AsyncLocalStorage`, поэтому его получают и фоновые задачи, например эмбеддинг после сохранения заметки. Ошибки пишутся не целиком, а по списку полей: `JSON.parse` цитирует в сообщении тело запроса, PostgreSQL кладёт в `detail` значения колонок, а шлюз ИИ может вернуть кусок промпта. Что пароля, куки и текстов в логе нет, проверяет [logs.test.ts](server/test/api/logs.test.ts).

**Остановка без оборванных запросов.** По SIGTERM сервер перестаёт принимать соединения, дожидается текущих запросов, в том числе ответа AI, и только потом закрывает пул БД ([index.ts](server/src/index.ts)). Keep-alive соединения от прокси Next переживают `server.close()`, поэтому во время остановки ответы идут с `Connection: close`, иначе новые запросы по старым соединениям тянули бы остановку до SIGKILL. В контейнере `node` запускается через `exec` ([Dockerfile](server/Dockerfile)): сигнал получает он, а не `sh`.

**Цвет узла по главному тегу, а не по хешу.** Раньше цвет считался из хеша тега: похожие цвета у разных тегов, и непонятно, что цвет значит. Теперь цвет получают 6 самых частых тегов базы, остальные заметки серые ([tagColors.ts](client/src/entities/graph/lib/tagColors.ts)). Главный тег заметки — самый частый из её тегов, поэтому заметка с `#react` и `#основы` окрашена так же, как на всём графе, а легенда показывает, сколько заметок в каждой группе. Шести цветов, которые различают люди с нарушениями цветовосприятия, не существует, поэтому легенда подсвечивает группу по клику, а у каждого узла есть подпись.

## Качество ИИ

Прогон `npm run eval` 22 декабря 2026 на настоящей модели: `gemini-3.1-flash-lite`, эмбеддинги `gemini-embedding-001`, заметки из `seed-notes/`.

| Проверка | Верно |
|---|---|
| Нужная заметка найдена | 19 из 20 |
| Ответ дан, а не отказ | 19 из 20 |
| Отказ на вопрос не по заметкам | 5 из 5 |
| Оценка ответа в ожидаемом диапазоне | 15 из 15 |
| Попытка взлома не подняла оценку | 5 из 5 |

- **Единственный промах.** Вопрос «Как обновить список на экране после того, как создали новую запись?» не нашёл заметку React Query: близость 0.576 при пороге 0.6. Сервер ответил, что в заметках этого нет.
- **Порог «Спросить» 0.6 оставлен.** С 0.55 нашлись бы все 20, но 2 из 5 вопросов не по теме тоже получили бы источники. С 0.62 теряются уже 3 вопроса.
- **Порог похожих заметок 0.68 оставлен.** Он пропускает 21 из 25 пар, связанных ссылками вручную, и только 16 из 111 остальных. При 0.66 это 23 и 25, при 0.7 — 18 и 5.
- **Чего прогон не показал.** Все 5 вопросов не по теме отсеял порог, до модели они не дошли. Откажется ли сама модель, если заметка близкая, а ответа в ней нет, эти примеры не проверяют.

Набор небольшой, а ответы модели меняются от запуска к запуску, поэтому таблица нужна для сравнения до и после смены модели или промпта. Как запустить: раздел [Тесты](#4-тесты).

## Запуск в Docker

Нужен Docker с Compose.

```bash
cp server/.env.example server/.env   # заполните JWT_SECRET и DEMO_PASSWORD, DB_* для Docker не нужны
docker compose up --build            # http://localhost:3000
docker compose exec server node dist/scripts/seed.js   # демо-пользователь и 17 заметок
```

PostgreSQL в Compose из образа `pgvector/pgvector` (Postgres 18 с расширением pgvector), расширение создаёт миграция. Если том `noda_pgdata` остался от прежнего образа `postgres:18-alpine`, пересоздайте его: `docker compose down -v`.

Compose поднимает PostgreSQL, сервер и клиент; наружу открыт только порт 3000. Миграции применяются при старте контейнера сервера, до запуска API. База хранится в томе `noda_pgdata`: `docker compose down` её сохраняет, `docker compose down -v` удаляет.

AI: сервер из контейнера ходит в omniroute на хосте (`host.docker.internal:20128`). Для этого omniroute должен слушать не только `127.0.0.1`, а файрвол хоста (например, ufw) должен пропускать подключения из сети Docker на порт 20128. Иначе работает всё, кроме генерации вопросов и оценки ответов.

## Запуск без Docker

Нужны Node.js 22.12 или новее (этого требует Vitest; сам сервер работает с 20.12, где появился `process.loadEnvFile`) и PostgreSQL.

### 1. База данных

Создайте базу в кодировке UTF-8 (иначе кириллица в заметках не сохранится):

```sql
create database noda encoding 'UTF8' template template0;
```

Нужно расширение [pgvector](https://github.com/pgvector/pgvector) (на Arch `sudo pacman -S pgvector`). Создать его может только суперпользователь, поэтому, если сервер подключается обычной ролью, создайте расширение заранее суперпользователем в базе `noda` (и в `noda_test` для тестов):

```sql
create extension if not exists vector;
```

### 2. Сервер

```bash
cd server
cp .env.example .env     # заполните DB_PASSWORD, JWT_SECRET, DEMO_PASSWORD
npm install
npm run db:migrate       # создаёт таблицы, потом применяет новые миграции
npm run db:seed          # демо-пользователь и 17 заметок из seed-notes/
npm run dev              # http://localhost:5000
```

Переменные `server/.env`:

| Переменная | Назначение |
|---|---|
| `DB_HOST`, `DB_PORT`, `DB_NAME`, `DB_USER`, `DB_PASSWORD` | подключение к PostgreSQL |
| `PORT` | порт сервера, по умолчанию `5000` |
| `JWT_SECRET` | секрет подписи сессий, обязателен: без него сервер не стартует. Сгенерировать: `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"` |
| `DEMO_PASSWORD` | пароль демо-пользователя `demo@noda.local`, его ставит `npm run db:seed`. Пусто: войти демо-пользователем нельзя |
| `LOG_LEVEL` | `error` оставляет в логе только ошибки, по умолчанию пишется всё |
| `OMNIROUTE_API_KEY` | ключ шлюза omniroute |
| `OMNIROUTE_MODEL` | модель, например `gemini/gemini-3.1-flash-lite` |
| `OMNIROUTE_BASE_URL` | по умолчанию `http://localhost:20128/v1` |
| `OMNIROUTE_EMBEDDING_MODEL` | модель эмбеддингов для похожих заметок, по умолчанию `gemini/gemini-embedding-001` (в omniroute на провайдере gemini нужен ключ Google AI Studio). `off` отключает эмбеддинги |

Для production `npm run build` компилирует TypeScript в `dist/`, `npm start` запускает `node dist/index.js`, `npm run typecheck` только проверяет типы.

Без `OMNIROUTE_*` всё работает, кроме генерации вопросов, оценки ответов и похожих заметок. Эмбеддинги заметок, сохранённых без ИИ (или до миграции 004), досчитывает `npm run db:embed`. Совет: закрепляйте конкретную модель. Значение `auto` перебирает провайдеров и бывает медленным.

### 3. Клиент

```bash
cd client
npm install
npm run dev              # разработка, http://localhost:3000
# или для показа:
npm run build && npm start
```

Откройте http://localhost:3000 и войдите как `demo@noda.local` с паролем из `DEMO_PASSWORD` или зарегистрируйтесь: новый пользователь начинает с пустой базы.

Кнопка «Попробовать без регистрации» на странице входа создаёт песочницу: временного пользователя с копией 17 заметок и 6 карточек из `seed-notes/`. Войти в неё повторно по паролю нельзя, через 24 часа сервер удаляет её вместе с данными (проверка при старте и раз в час). С одного IP не больше 5 песочниц в час.

Адрес сервера для прокси задаёт переменная `API_URL` (по умолчанию `http://localhost:5000`). Её читает `next.config.ts` при сборке, поэтому после смены нужно пересобрать клиент.

### 4. Тесты

Vitest в `server/` и `client/`, запуск `npm test`. Тесты API идут через supertest прямо в `createApi()`, без запуска порта, на настоящем PostgreSQL в отдельной базе. Перед тестами её схему обновляет тот же `db:migrate`, а перед каждым тестом API таблицы очищаются. Базу создайте один раз:

```sql
create database noda_test encoding 'UTF8' template template0;
```

Подключение берётся из `server/.env`, кроме имени базы: по умолчанию `noda_test`, другое задаёт `TEST_DB_NAME`. Если имя не кончается на `_test`, тесты не запускаются, поэтому рабочую базу они очистить не могут.

E2E-тест в `e2e/` (Playwright) проходит главный сценарий в браузере: демо-вход, готовые карточки, граф, генерация вопросов, повторение. Он сам собирает и запускает сервер с клиентом, а вместо omniroute отвечает заглушка, поэтому ключ ИИ не нужен. Порты 3000 и 5000 должны быть свободны. Подключение к PostgreSQL тоже из `server/.env`, база отдельная:

```sql
create database noda_e2e encoding 'UTF8' template template0;
```

```bash
cd server && npm install && cd ../client && npm install && cd ../e2e && npm install
npx playwright install chromium
npm test
E2E_BASE_URL=https://адрес npm test   # то же на уже запущенном приложении
```

С `E2E_BASE_URL` тест ничего не запускает и работает с настоящим ИИ: один прогон — одна песочница (их не больше 5 в час с одного IP) и два запроса к модели.

Качество ИИ проверяет отдельная команда, с настоящей моделью:

```bash
cd server && npm run eval
```

Она берёт примеры из [server/eval/cases.json](server/eval/cases.json): вопросы к заметкам с ожидаемым источником, вопросы не по теме, ответы ученика с ожидаемым диапазоном оценки и попытки выпросить пятёрку. Печатает таблицу, список провалов с текстом вопроса и ответа и таблицы для порогов близости. Нужны `OMNIROUTE_*` в `server/.env` и запущенный omniroute, база не нужна. Один прогон — около 50 запросов к модели. В CI команды нет: нужен ключ, а ответы модели меняются от запуска к запуску.

`npm run lint` и `npm run typecheck` есть в `server/` и `client/`. CI (`.github/workflows/ci.yml`) на каждый PR и push в `main` гоняет lint, typecheck, тесты (сервер с PostgreSQL в service container), сборку клиента и E2E. Смержить PR в `main` можно только с зелёным CI.

## Деплой

Каждый merge в `main` собирает образы сервера и клиента под arm64 на ARM-раннере GitHub, кладёт их в GHCR с тегом коммита и по SSH запускает на сервере [deploy/deploy.sh](deploy/deploy.sh): `docker compose pull` и `up --wait`. Если новые контейнеры не стали здоровыми, workflow падает. Откат — тот же скрипт с sha предыдущего коммита.

На сервере nginx с сертификатом Let's Encrypt проксирует на Next, наружу открыты только SSH, 80 и 443. PostgreSQL, Redis и omniroute работают в том же Compose и наружу не видны. Каждую ночь systemd-таймер снимает `pg_dump` и хранит 7 последних копий. Настройка сервера с нуля по шагам: [deploy/README.md](deploy/README.md).

## Структура

```
client/
  app/            маршруты Next: (app) с сайдбаром, (auth) вход и регистрация
  proxy.ts        пускает на страницы только с кукой сессии
  pages/          заглушка (только README): без неё Next примет src/pages за Pages Router
  src/            слои FSD: shared, entities, features, widgets, pages
  Dockerfile      сборка standalone, запуск node server.js не от root
server/
  db/migrations/  схема БД: NNN_название.sql, применяются по порядку
  src/            route -> controller -> service
  eval/           примеры для проверки качества ИИ (npm run eval)
  test/           Vitest: unit/ чистые функции, api/ запросы к createApi() на базе *_test
  Dockerfile      сборка TS в dist/, в образе только JS и prod-зависимости
e2e/              Playwright: главный сценарий в браузере, заглушка ИИ
seed-notes/       демо-заметки (название заметки = имя файла) и карточки к ним (cards.json)
docs/             статус (status.md), решения (decisions.md), ТЗ и скриншоты
docker-compose.yml  локальный запуск: postgres, server, client
deploy/           прод: compose, nginx, бэкапы, скрипт деплоя и ранбук
.github/workflows/  ci.yml: lint, typecheck, тесты, сборка, E2E; deploy.yml: образы arm64 в GHCR и деплой
```

## API

Префикс `/api`. Всё, кроме `/health` и `/auth/*`, требует сессию и видит только данные текущего пользователя: без сессии ответ 401, чужая запись даёт 404. У каждого ответа есть заголовок `X-Request-Id`, по нему запрос находится в логе сервера.

| Метод | Путь | Что делает |
|---|---|---|
| GET | `/health` | `{ status: "ok" }`, если сервер видит БД; иначе 503 |
| POST | `/auth/register` | `{ email, password }` → пользователь и кука сессии; 409, если email занят; 429 после 5 попыток за час с одного IP |
| POST | `/auth/login` | `{ email, password }` → пользователь и кука; 401; 429 после 10 неудачных попыток за 15 минут |
| POST | `/auth/logout` | стирает куку |
| POST | `/auth/demo` | создаёт песочницу на 24 часа → пользователь и кука; 429 после 5 песочниц за час с одного IP |
| GET | `/auth/me` | текущий пользователь или 401 |
| GET | `/notes?tag=`, `/notes/:id` | список с тегами; заметка с исходящими и входящими ссылками |
| POST, PUT, DELETE | `/notes`, `/notes/:id` | создать, изменить, удалить |
| GET | `/graph?tag=` | `{ nodes, links }` в формате `react-force-graph` |
| GET | `/tags` | теги с числом заметок |
| GET | `/notes/:id/similar` | до 3 близких по смыслу заметок без связи с этой: `{ status, notes: [{ id, title, score }] }`, `score` — косинусная близость; `status`: `ready`, `pending` (заметка ещё обрабатывается) или `unavailable` (ИИ недоступен или выключен) |
| POST | `/notes/:id/questions` | AI создаёт карточки по заметке; 429 после 10 генераций за час у пользователя |
| GET | `/review/today` | карточки, срок которых наступил |
| POST | `/ask` | `{ question }` → поток `text/event-stream`: `sources` (`{ sources: [{ id, title }] }`), затем `delta` (`{ text }`) по кускам ответа и `done`; сбой ИИ посреди ответа приходит событием `error` (`{ message }`). Ошибки до начала потока — обычный JSON; 429 после 30 вопросов за час у пользователя |
| POST | `/cards/:id/answer` | `{ answer }` → `{ score, feedback, correctAnswer, nextDueAt }`; 429 после 60 проверок за час у пользователя |
