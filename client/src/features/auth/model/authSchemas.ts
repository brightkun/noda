import { z } from "zod";

const email = z.string().trim().toLowerCase().pipe(z.email("Некорректный email"));

export const loginSchema = z.object({
  email,
  password: z.string().min(1, "Введите пароль"),
});

export const registerSchema = z
  .object({
    email,
    password: z
      .string()
      .min(8, "Не короче 8 символов")
      // сервер хеширует bcrypt, а он учитывает только первые 72 байта
      .refine(
        (password) => new TextEncoder().encode(password).length <= 72,
        "Пароль слишком длинный",
      ),
    confirmPassword: z.string(),
  })
  .refine((values) => values.password === values.confirmPassword, {
    message: "Пароли не совпадают",
    path: ["confirmPassword"],
  });

export type LoginValues = z.infer<typeof loginSchema>;
export type RegisterValues = z.infer<typeof registerSchema>;
