import "./config/env";
import createApi from "./createApi";
import { pool } from "./plugins/pg";
import { CLEANUP_INTERVAL_MS } from "./config/cleanup";
import { SEED_EMBEDDINGS_RETRY_MS } from "./config/demo";
import { waitForEmbeddings } from "./services/embeddings.service";
import { deleteExpiredSandboxes } from "./services/sandbox.service";
import { deleteExpiredSessions } from "./services/session.service";
import { prepareSeedEmbeddings } from "./services/seedEmbeddings.service";
import { describeError, log } from "./utils/logger";

const app = createApi();

const port = Number(process.env.PORT) || 5000;

const server = app.listen(port, () => {
  log.info("Сервер запущен", { port });
});

// Истёкшие песочницы и сессии удаляем при старте и затем раз в час. Ошибку только пишем
// в лог: сбой очистки не повод ронять API, через час будет новая попытка
const cleanup = async () => {
  try {
    const sandboxes = await deleteExpiredSandboxes();
    const sessions = await deleteExpiredSessions();

    if (sandboxes > 0 || sessions > 0) log.info("Удалено истёкшее", { sandboxes, sessions });
  } catch (err) {
    log.error("Очистка истёкшего не удалась", { error: describeError(err) });
  }
};

void cleanup();
const cleanupTimer = setInterval(cleanup, CLEANUP_INTERVAL_MS);

let stopping = false;

// Векторы заметок-примеров готовим заранее, чтобы песочницы их только копировали.
// Шлюз может подняться позже сервера: при неудаче повторяем через 1, 2, 4… минуты,
// но не реже раза в час
let retryTimer: NodeJS.Timeout | undefined;

const prepareSeed = async (retryMs: number) => {
  if ((await prepareSeedEmbeddings()) || stopping) return;

  retryTimer = setTimeout(
    () => void prepareSeed(Math.min(retryMs * 2, SEED_EMBEDDINGS_RETRY_MS.max)),
    retryMs,
  );
};

void prepareSeed(SEED_EMBEDDINGS_RETRY_MS.min);

// server.close() не закрывает уже открытые keep-alive соединения: Next шлёт
// по ним новые запросы, и остановка может тянуться, пока Docker не убьёт процесс.
// Поэтому во время остановки отвечаем с Connection: close, и Node закрывает
// соединение сразу после ответа
server.prependListener("request", (_req, res) => {
  if (stopping) {
    res.setHeader("Connection", "close");
  }
});

// docker compose stop шлёт SIGTERM, Ctrl+C в терминале — SIGINT.
// server.close() перестаёт принимать новые соединения и ждёт, пока ответят
// текущие запросы; только после этого закрываем пул: запросу, который
// ещё выполняется, база нужна до конца. Эмбеддинги после сохранения заметок
// считаются в фоне, их тоже дожидаемся: при зависшем ИИ до таймаута запроса (10 с)
const shutdown = (signal: NodeJS.Signals) => {
  log.info("Останавливаюсь, дожидаюсь текущих запросов", { signal });
  stopping = true;
  clearInterval(cleanupTimer);
  clearTimeout(retryTimer);

  server.close(async (err) => {
    await waitForEmbeddings();
    await pool.end();
    process.exit(err ? 1 : 0);
  });
};

process.once("SIGTERM", shutdown);
process.once("SIGINT", shutdown);
