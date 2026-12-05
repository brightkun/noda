import { Request, Response } from "express";
import { SESSION_COOKIE, sessionCookieOptions } from "../config/auth";
import { loginBodySchema, registerBodySchema } from "../schemas/auth.schema";
import { getUserId } from "../utils/getUserId";
import * as authService from "../services/auth.service";

const startSession = (res: Response, userId: number) => {
  res.cookie(SESSION_COOKIE, authService.signSession(userId), sessionCookieOptions);
};

export const register = async (req: Request, res: Response) => {
  const input = registerBodySchema.parse(req.body);
  const user = await authService.register(input);

  startSession(res, user.id);
  res.status(201).json(user);
};

export const login = async (req: Request, res: Response) => {
  const input = loginBodySchema.parse(req.body);
  const user = await authService.login(input);

  startSession(res, user.id);
  res.json(user);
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
