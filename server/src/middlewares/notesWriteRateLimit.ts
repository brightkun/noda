import { rateLimit } from "express-rate-limit";
import { getUserId } from "../utils/getUserId";

// Каждое сохранение перечитывает все заметки пользователя (syncLinks) и считает эмбеддинг
// через шлюз ИИ. Без лимита скрипт из демо-песочницы занял бы и базу, и общую квоту ИИ.
// Счётчик на пользователя, общий на создание, правку и удаление
export const notesWriteRateLimit = rateLimit({
  windowMs: 60 * 60 * 1000,
  limit: 300,
  keyGenerator: (req) => String(getUserId(req)),
  standardHeaders: "draft-8",
  legacyHeaders: false,
  message: { message: "Можно сохранять заметки не больше 300 раз в час. Попробуйте позже." },
});
