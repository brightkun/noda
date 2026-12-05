import { Request } from "express";
import { apiError } from "./apiError";

// userId в Request необязательный (number | undefined). Эта функция сужает тип до number,
// чтобы в контроллерах не писать небезопасное req.userId!
export const getUserId = (req: Request): number => {
  if (req.userId === undefined) throw apiError.unauthorized("Нужно войти");

  return req.userId;
};
