import { z } from "zod";

export const askBodySchema = z.object({
  question: z
    .string()
    .trim()
    .min(1, "Введите вопрос")
    .max(500, "Вопрос слишком длинный: не больше 500 символов"),
});

export type AskInput = z.infer<typeof askBodySchema>;
