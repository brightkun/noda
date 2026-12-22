import { randomUUID } from "node:crypto";
import { NextFunction, Request, Response } from "express";
import { ZodError } from "zod";
import { describeError, log, runWithRequestId } from "../utils/logger";

const describeFailure = (err: unknown) =>
  err instanceof ZodError
    ? { message: `Некорректные поля: ${err.issues.map((issue) => issue.path.join(".")).join(", ")}` }
    : describeError(err);

// Даёт запросу id, возвращает его в X-Request-Id и пишет в лог одну строку, когда ответ закончен.
// Id всегда свой: присланному снаружи верить нельзя, им можно запутать поиск по логу.
// Причину ошибки сюда передают через res.locals.error (errorHandler и ask.controller)
export const requestLog = (req: Request, res: Response, next: NextFunction) => {
  const requestId = randomUUID();
  const startedAt = performance.now();
  // Без строки запроса: в ней могут оказаться данные пользователя
  const path = req.originalUrl.split("?")[0];

  res.setHeader("X-Request-Id", requestId);

  // close, а не finish: приходит и тогда, когда клиент ушёл, не дождавшись ответа
  res.on("close", () => {
    const error: unknown = res.locals.error;
    const status = res.headersSent ? res.statusCode : undefined;
    // Поток «Спросить» начинается со статуса 200 и может сломаться уже после него
    const isFailure = res.statusCode >= 500 || (res.statusCode < 400 && error !== undefined);

    // Healthcheck Docker приходит каждые 10 секунд: успешные только засоряют лог
    if (path === "/api/health" && !isFailure) return;

    log[isFailure ? "error" : "info"]("Запрос", {
      requestId,
      method: req.method,
      path,
      status,
      durationMs: Math.round(performance.now() - startedAt),
      userId: req.userId,
      ...(!res.writableFinished && { aborted: true }),
      ...(error !== undefined && { error: describeFailure(error) }),
    });
  });

  runWithRequestId(requestId, next);
};
