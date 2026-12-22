import { CookieOptions } from "express";

export const SESSION_COOKIE = "noda_session";
export const SESSION_TTL_SECONDS = 7 * 24 * 60 * 60;

export const sessionCookieOptions: CookieOptions = {
  httpOnly: true, // JavaScript в браузере куку не прочитает (защита от кражи через XSS)
  sameSite: "lax",
  secure: process.env.NODE_ENV === "production",
  path: "/",
  maxAge: SESSION_TTL_SECONDS * 1000,
};
