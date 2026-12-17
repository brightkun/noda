import { z } from "zod";

// Те же правила, что у сервера (askBodySchema): ошибку видно сразу, без запроса
export const askFormSchema = z.object({
  question: z
    .string()
    .trim()
    .min(1, "Введите вопрос")
    .max(500, "Вопрос слишком длинный: не больше 500 символов"),
});

export type AskFormValues = z.infer<typeof askFormSchema>;
