import { NextFunction, Request, Response } from "express";
import { SESSION_COOKIE, sessionCookieOptions } from "../config/auth";
import { verifySession } from "../services/auth.service";
import { apiError } from "../utils/apiError";

export const requireAuth = (req: Request, res: Response, next: NextFunction) => {
  // cookie-parser типизирует cookies как Record<string, any>, поэтому сужаем сами
  const token: unknown = req.cookies?.[SESSION_COOKIE];
  const userId = typeof token === "string" ? verifySession(token) : null;

  if (userId === null) {
    // Кука есть, но токен истёк или подделан: стираем её. Иначе proxy.ts на клиенте
    // видит куку и пускает на страницы, а API отвечает 401, и вход крутится по кругу
    if (token !== undefined) {
      const { maxAge, ...clearOptions } = sessionCookieOptions;
      res.clearCookie(SESSION_COOKIE, clearOptions);
    }
    throw apiError.unauthorized("Нужно войти");
  }

  req.userId = userId;
  next();
};
