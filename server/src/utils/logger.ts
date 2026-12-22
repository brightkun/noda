import { AsyncLocalStorage } from "node:async_hooks";
import { DatabaseError } from "pg";
import { isApiError } from "./apiError";

// Одна запись — одна строка JSON: её легко найти через grep и разобрать через jq.
// Сюда не передают тексты заметок и ответов, тело запроса, заголовки, почту и ответы модели
type Fields = Record<string, unknown>;

// Id текущего запроса. AsyncLocalStorage сама проносит его через await и фоновые задачи,
// запущенные из запроса, поэтому сервисам не нужно передавать req
const requestContext = new AsyncLocalStorage<{ requestId: string }>();

export const runWithRequestId = (requestId: string, fn: () => void): void =>
  requestContext.run({ requestId }, fn);

const write = (level: "info" | "error", msg: string, fields: Fields) => {
  // LOG_LEVEL=error оставляет только ошибки: так в тестах и в npm run eval.
  // Читаем при каждой записи, чтобы тест мог сменить значение
  if (level === "info" && process.env.LOG_LEVEL === "error") return;

  const line = JSON.stringify({
    time: new Date().toISOString(),
    level,
    msg,
    ...requestContext.getStore(),
    ...fields,
  });

  if (level === "error") console.error(line);
  else console.log(line);
};

export const log = {
  info: (msg: string, fields: Fields = {}) => write("info", msg, fields),
  error: (msg: string, fields: Fields = {}) => write("error", msg, fields),
};

// Причина ошибки для лога. Берём только известные поля, а не ошибку целиком:
// в detail от PostgreSQL и в body от express.json() лежат данные пользователя
export const describeError = (err: unknown): Fields => {
  // Наши ошибки API — простые объекты с готовым текстом, стек им не нужен
  if (!(err instanceof Error)) {
    return { message: isApiError(err) ? err.message : "Брошено не исключение" };
  }

  const fields: Fields = { name: err.name };

  // SyntaxError от JSON.parse цитирует разбираемый текст, а в нём может быть пароль.
  // PostgreSQL цитирует неверное значение после двоеточия: «...for type integer: "abc"»
  if (err instanceof DatabaseError) fields.message = err.message.replace(/: ".*$/s, "");
  else if (!(err instanceof SyntaxError)) fields.message = err.message;

  // code — у PostgreSQL и сетевых ошибок, type — у express.json() (entity.parse.failed)
  if ("code" in err) fields.code = err.code;
  if ("type" in err) fields.type = err.type;
  // «fetch failed» сама по себе ни о чём не говорит, причина (ECONNREFUSED) лежит в cause
  if (err.cause !== undefined) fields.cause = describeError(err.cause);
  // Ошибки 4xx от Express ожидаемые. Из стека берём только строки вызовов: первая повторяет message
  if (!isApiError(err)) fields.stack = err.stack?.split("\n").filter((line) => /^\s+at /.test(line));

  return fields;
};
