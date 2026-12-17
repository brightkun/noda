import { Request } from "express";
import { rateLimit } from "express-rate-limit";
import { getUserId } from "../utils/getUserId";

// Квота AI-провайдера общая на всех, поэтому лимит на пользователя, а не на IP:
// иначе пользователи за одним NAT (общежитие, офис) делили бы один счётчик.
// Стоят после requireAuth (app.use("/api", requireAuth)), userId уже известен.
// Неудачные запросы тоже считаем: вызов AI мог состояться и потратить квоту
const byUser = (req: Request) => String(getUserId(req));

const HOUR_MS = 60 * 60 * 1000;

export const questionsRateLimit = rateLimit({
  windowMs: HOUR_MS,
  limit: 10,
  keyGenerator: byUser,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  message: { message: "Можно генерировать вопросы не больше 10 раз в час. Попробуйте позже." },
});

export const answerRateLimit = rateLimit({
  windowMs: HOUR_MS,
  limit: 60,
  keyGenerator: byUser,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  message: { message: "Можно проверять не больше 60 ответов в час. Попробуйте позже." },
});

// Каждый вопрос — эмбеддинг и, если нашлись заметки, ответ модели
export const askRateLimit = rateLimit({
  windowMs: HOUR_MS,
  limit: 30,
  keyGenerator: byUser,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  message: { message: "Можно задавать не больше 30 вопросов в час. Попробуйте позже." },
});
