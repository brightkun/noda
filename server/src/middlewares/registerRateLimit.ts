import { rateLimit } from "express-rate-limit";

// bcrypt на каждой регистрации нагружает CPU, а без лимита легко насоздавать аккаунтов.
// Считаем все попытки, включая 409: хеш считается и для них
export const registerRateLimit = rateLimit({
  windowMs: 60 * 60 * 1000,
  limit: 5,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  message: { message: "Слишком много регистраций с вашего адреса. Попробуйте через час." },
});
