import { rateLimit } from "express-rate-limit";

// Каждая песочница — пользователь и копия всех заметок-примеров в базе.
// Без лимита любой скрипт заполнил бы базу мусором до очистки
export const sandboxRateLimit = rateLimit({
  windowMs: 60 * 60 * 1000,
  limit: 5,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  message: { message: "Слишком много демо-входов с вашего адреса. Попробуйте через час." },
});
