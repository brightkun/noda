import request from "supertest";
import type { Express } from "express";
import { SESSION_COOKIE } from "../src/config/auth";

export const PASSWORD = "correct-horse-battery";

export type TestUser = { id: number; email: string };

// agent хранит куки между запросами, как браузер: после регистрации он уже вошёл
export const registerUser = async (app: Express, email: string) => {
  const agent = request.agent(app);
  const res = await agent.post("/api/auth/register").send({ email, password: PASSWORD });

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
