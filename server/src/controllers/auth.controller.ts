import { Request, Response } from "express";
import { SESSION_COOKIE, SESSION_TTL_SECONDS, sessionCookieOptions } from "../config/auth";
import { loginBodySchema, registerBodySchema } from "../schemas/auth.schema";
import { getUserId } from "../utils/getUserId";
import * as authService from "../services/auth.service";
import * as sandboxService from "../services/sandbox.service";

// У песочницы сессия кончается вместе с ней: после удаления пользователя
// токен с его id не должен оставаться рабочим. Обычная сессия живёт 7 дней
const startSession = (res: Response, user: authService.PublicUser) => {
  const ttlSeconds = user.expiresAt
    ? Math.max(0, Math.floor((user.expiresAt.getTime() - Date.now()) / 1000))
    : SESSION_TTL_SECONDS;

  res.cookie(SESSION_COOKIE, authService.signSession(user.id, ttlSeconds), {
    ...sessionCookieOptions,
    maxAge: ttlSeconds * 1000,
  });
};

export const register = async (req: Request, res: Response) => {
  const input = registerBodySchema.parse(req.body);
  const user = await authService.register(input);

  startSession(res, user);
  res.status(201).json(user);
};

export const login = async (req: Request, res: Response) => {
  const input = loginBodySchema.parse(req.body);
  const user = await authService.login(input);

  startSession(res, user);
  res.json(user);
};

export const demo = async (req: Request, res: Response) => {
  const user = await sandboxService.createSandbox();

  startSession(res, user);
  res.status(201).json(user);
};

export const logout = async (req: Request, res: Response) => {
  // clearCookie должен получить те же path/sameSite/secure, иначе браузер куку не удалит
  const { maxAge, ...clearOptions } = sessionCookieOptions;

  res.clearCookie(SESSION_COOKIE, clearOptions);
  res.status(204).end();
};

export const me = async (req: Request, res: Response) => {
  res.json(await authService.getUser(getUserId(req)));
};
