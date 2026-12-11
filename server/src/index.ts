import "./config/env";
import createApi from "./createApi";
import { pool } from "./plugins/pg";
import { SANDBOX_CLEANUP_INTERVAL_MS } from "./config/demo";
import { deleteExpiredSandboxes } from "./services/sandbox.service";

const app = createApi();

const port = Number(process.env.PORT) || 5000;

const server = app.listen(port, () => {
  console.log(`server is on ${port}`);
});

// Истёкшие песочницы удаляем при старте и затем раз в час. Ошибку только пишем
// в лог: сбой очистки не повод ронять API, через час будет новая попытка
const cleanupSandboxes = async () => {
  try {
    const deleted = await deleteExpiredSandboxes();

    if (deleted > 0) console.log(`Удалено истёкших песочниц: ${deleted}`);
  } catch (err) {
    console.error("Очистка песочниц не удалась:", err);
  }
};

void cleanupSandboxes();
const cleanupTimer = setInterval(cleanupSandboxes, SANDBOX_CLEANUP_INTERVAL_MS);

let stopping = false;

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
// ещё выполняется, база нужна до конца
const shutdown = (signal: NodeJS.Signals) => {
  console.log(`${signal}: дожидаюсь текущих запросов и останавливаюсь`);
  stopping = true;
  clearInterval(cleanupTimer);

  server.close(async (err) => {
    await pool.end();
    process.exit(err ? 1 : 0);
  });
};

process.once("SIGTERM", shutdown);
process.once("SIGINT", shutdown);
