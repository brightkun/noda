import { Request, Response } from "express";
import { SESSION_COOKIE, sessionCookieOptions } from "../config/auth";

// cookie-parser типизирует cookies как Record<string, any>, поэтому сужаем сами
export const readSessionCookie = (req: Request): string | undefined => {
  const token: unknown = req.cookies?.[SESSION_COOKIE];

  return typeof token === "string" ? token : undefined;
};

export const clearSessionCookie = (res: Response): void => {
  // clearCookie должен получить те же path/sameSite/secure, иначе браузер куку не удалит
  const { maxAge, ...clearOptions } = sessionCookieOptions;

  res.clearCookie(SESSION_COOKIE, clearOptions);
};
