import { NextFunction, Request, Response } from "express";
import { findSessionUserId } from "../services/session.service";
import { apiError } from "../utils/apiError";
import { clearSessionCookie, readSessionCookie } from "../utils/sessionCookie";

// Один запрос к базе на каждый запрос к API: зато выход действует сразу
export const requireAuth = async (req: Request, res: Response, next: NextFunction) => {
  const token = readSessionCookie(req);
  const userId = token === undefined ? null : await findSessionUserId(token);

  if (userId === null) {
    // Кука есть, а сессии нет: стираем куку. Иначе proxy.ts на клиенте видит её
    // и пускает на страницы, а API отвечает 401, и вход крутится по кругу
    if (token !== undefined) clearSessionCookie(res);

    throw apiError.unauthorized("Нужно войти");
  }

  req.userId = userId;
  next();
};
