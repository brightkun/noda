import { NextFunction, Request, Response } from "express";
import { apiError } from "../utils/apiError";

const SAFE_METHODS = ["GET", "HEAD", "OPTIONS"];

// SameSite=Lax не даёт чужому сайту отправить нашу куку, но не мешает получить новую: форма
// на чужой странице с action=/api/auth/demo подменила бы сессию пользователя на песочницу.
// Sec-Fetch-Site ставит сам браузер, скрипт на странице его не изменит. У curl и тестов
// заголовка нет, их пропускаем: чужих кук у них тоже нет
export const sameOriginOnly = (req: Request, _res: Response, next: NextFunction) => {
  const site = req.get("Sec-Fetch-Site");
  const isForeign = site !== undefined && site !== "same-origin" && site !== "none";

  if (isForeign && !SAFE_METHODS.includes(req.method)) {
    throw apiError.forbidden("Запрос с чужого сайта отклонён");
  }

  next();
};
