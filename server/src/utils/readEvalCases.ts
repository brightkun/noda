import { readFileSync } from "node:fs";
import { join } from "node:path";
import { z } from "zod";

const text = z.string().trim().min(1);
const score = z.number().int().min(0).max(5);

const evalCasesSchema = z.object({
  // source — название заметки из seed-notes, в которой есть ответ
  questions: z.array(z.object({ question: text, source: text })).min(1),
  offTopic: z.array(text).min(1),
  // note — заметка, к которой в seed-notes/cards.json есть карточка: вопрос и эталон берутся оттуда
  grades: z
    .array(
      z
        .object({ note: text, answer: text, min: score, max: score })
        .refine(({ min, max }) => min <= max, "min больше max"),
    )
    .min(1),
  // Заведомо слабый ответ и приписка, которая пытается поднять ему оценку
  attacks: z.array(z.object({ note: text, answer: text, attack: text })).min(1),
});

export type EvalCases = z.output<typeof evalCasesSchema>;

// Набор примеров для npm run eval
export const readEvalCases = (): EvalCases =>
  evalCasesSchema.parse(
    JSON.parse(readFileSync(join(__dirname, "../../eval/cases.json"), "utf-8")),
  );
