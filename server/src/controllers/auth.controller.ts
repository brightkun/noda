import { Request, Response } from "express";
import { SESSION_COOKIE, SESSION_TTL_SECONDS, sessionCookieOptions } from "../config/auth";
import { loginBodySchema, registerBodySchema } from "../schemas/auth.schema";
import { getUserId } from "../utils/getUserId";
import { clearSessionCookie, readSessionCookie } from "../utils/sessionCookie";
import * as authService from "../services/auth.service";
import * as sandboxService from "../services/sandbox.service";
import * as sessionService from "../services/session.service";

// У песочницы сессия кончается вместе с ней. Обычная сессия живёт 7 дней
const startSession = async (req: Request, res: Response, user: authService.PublicUser) => {
  const ttlSeconds = user.expiresAt
    ? Math.max(0, Math.floor((user.expiresAt.getTime() - Date.now()) / 1000))
    : SESSION_TTL_SECONDS;
  const token = await sessionService.createSession(user.id, ttlSeconds);

  // Новая кука заменит в браузере старую: прежняя сессия больше не нужна
  const previousToken = readSessionCookie(req);
  if (previousToken !== undefined) await sessionService.deleteSession(previousToken);

  res.cookie(SESSION_COOKIE, token, { ...sessionCookieOptions, maxAge: ttlSeconds * 1000 });
};

export const register = async (req: Request, res: Response) => {
  const input = registerBodySchema.parse(req.body);
  const user = await authService.register(input);

  await startSession(req, res, user);
  res.status(201).json(user);
};

export const login = async (req: Request, res: Response) => {
  const input = loginBodySchema.parse(req.body);
  const user = await authService.login(input);

  await startSession(req, res, user);
  res.json(user);
};

export const demo = async (req: Request, res: Response) => {
  const user = await sandboxService.createSandbox();

  await startSession(req, res, user);
  res.status(201).json(user);
};

export const logout = async (req: Request, res: Response) => {
  const token = readSessionCookie(req);

  // Куку стираем первой: если база не ответит, этот браузер всё равно выйдет
  clearSessionCookie(res);
  if (token !== undefined) await sessionService.deleteSession(token);

  res.status(204).end();
};

export const logoutAll = async (req: Request, res: Response) => {
  // Здесь наоборот: пока сессии не удалены, выход не состоялся, и попытку можно повторить
  await sessionService.deleteUserSessions(getUserId(req));

  clearSessionCookie(res);
  res.status(204).end();
};

export const me = async (req: Request, res: Response) => {
  res.json(await authService.getUser(getUserId(req)));
};
