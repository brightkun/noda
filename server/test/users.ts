import request from "supertest";
import type { Express } from "express";
import { SESSION_COOKIE } from "../src/config/auth";

export const PASSWORD = "correct-horse-battery";

export type TestUser = { id: number; email: string; expiresAt: string | null };

// Регистрация ограничена 5 в час с одного IP, а счётчик общий на весь файл тестов.
// У каждой регистрации свой адрес из TEST-NET-2, чтобы тесты не упирались в лимит.
// supertest ходит с 127.0.0.1, loopback в trust proxy: Express берёт IP из X-Forwarded-For
let lastIp = 0;

export const uniqueIp = (): string => {
  lastIp += 1;
  return `198.51.100.${(lastIp % 250) + 1}`;
};

// agent хранит куки между запросами, как браузер: после регистрации он уже вошёл
export const registerUser = async (app: Express, email: string) => {
  const agent = request.agent(app);
  const res = await agent
    .post("/api/auth/register")
    .set("X-Forwarded-For", uniqueIp())
    .send({ email, password: PASSWORD });

  if (res.status !== 201) {
    throw new Error(`Регистрация ${email} вернула ${res.status}: ${res.text}`);
  }

  const user: TestUser = res.body;

  return { agent, user };
};

// Строка Set-Cookie с кукой сессии. В типах supertest заголовки ответа any,
// поэтому сужаем сами: Set-Cookie всегда массив строк
export const sessionCookie = (res: request.Response): string | undefined => {
  const cookies: unknown = res.headers["set-cookie"];

  if (!Array.isArray(cookies)) return undefined;

  return cookies.find(
    (cookie): cookie is string =>
      typeof cookie === "string" && cookie.startsWith(`${SESSION_COOKIE}=`),
  );
};

// Токен из куки ответа. Пустая строка, если куки нет
export const sessionToken = (res: request.Response): string =>
  sessionCookie(res)?.split(";")[0]?.replace(`${SESSION_COOKIE}=`, "") ?? "";
