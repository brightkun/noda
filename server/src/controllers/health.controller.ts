import { Request, Response } from "express";
import * as healthService from "../services/health.service";

// Для healthcheck контейнера и проверки после деплоя: сервер жив и видит БД
export const getHealth = async (_req: Request, res: Response) => {
  try {
    await healthService.pingDb();
    res.json({ status: "ok" });
  } catch (err) {
    // Детали ошибки наружу не отдаём, эндпоинт открыт без входа: причина только в логе
    res.locals.error = err;
    res.status(503).json({ status: "error", message: "База данных недоступна" });
  }
};
