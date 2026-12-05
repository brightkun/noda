import { CookieOptions } from "express";
import { requireEnv } from "./env";

export const SESSION_COOKIE = "noda_session";
export const SESSION_TTL_SECONDS = 7 * 24 * 60 * 60;

// Без секрета подписи сервер не должен стартовать: читаем сразу при импорте
export const JWT_SECRET = requireEnv("JWT_SECRET");

export const sessionCookieOptions: CookieOptions = {
  httpOnly: true, // JavaScript в браузере куку не прочитает (защита от кражи через XSS)
  sameSite: "lax",
  secure: process.env.NODE_ENV === "production",
  path: "/",
  maxAge: SESSION_TTL_SECONDS * 1000,
};
