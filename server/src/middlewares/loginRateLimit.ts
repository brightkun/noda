import { rateLimit } from "express-rate-limit";

// Защита от перебора паролей: 10 неудачных попыток за 15 минут с одного IP.
// skipSuccessfulRequests: успешные входы (ответ < 400) в лимит не считаются
export const loginRateLimit = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  skipSuccessfulRequests: true,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  message: { message: "Слишком много попыток входа. Попробуйте через 15 минут." },
});
