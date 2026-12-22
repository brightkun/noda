import { NextFunction, Request, Response } from "express";
import { ZodError } from "zod";
import { isApiError } from "../utils/apiError";

export const errorHandler = (
  err: unknown,
  req: Request,
  res: Response,
  // Не используется, но обязателен: по 4 аргументам Express отличает обработчик ошибок
  _next: NextFunction,
) => {
  // Саму ошибку запишет requestLog, в одной строке с запросом
  res.locals.error = err;

  if (err instanceof ZodError) {
    return res.status(400).json({
      message: "Некорректные данные",
      issues: err.issues,
    });
  }

  if (isApiError(err)) {
    return res.status(err.status).json({ message: err.message });
  }

  res.status(500).json({ message: "Внутренняя ошибка сервера" });
};
