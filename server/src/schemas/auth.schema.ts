import { z } from "zod";

const emailSchema = z
  .string()
  .trim()
  .toLowerCase()
  .pipe(z.email("Некорректный email"));

export const registerBodySchema = z.object({
  email: emailSchema,
  password: z
    .string()
    .min(8, "Пароль не короче 8 символов")
    // bcrypt учитывает только первые 72 байта; кириллица занимает 2 байта на символ
    .refine((password) => Buffer.byteLength(password) <= 72, "Пароль слишком длинный"),
});

// При входе правила длины не проверяем: ошибка должна быть одна, «неверный email или пароль»
export const loginBodySchema = z.object({
  email: emailSchema,
  password: z.string().min(1, "Введите пароль"),
});

export type RegisterInput = z.infer<typeof registerBodySchema>;
export type LoginInput = z.infer<typeof loginBodySchema>;
