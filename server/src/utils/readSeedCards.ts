import { readFileSync } from "node:fs";
import { join } from "node:path";
import { z } from "zod";
import { SEED_DIR } from "./readSeedNotes";

const seedCardsSchema = z
  .array(
    z.object({
      note: z.string().min(1), // название заметки из seed-notes
      question: z.string().min(1),
      answer: z.string().min(1),
    }),
  )
  .min(1);

export type SeedCard = z.output<typeof seedCardsSchema>[number];

// Готовые карточки к заметкам-примерам. Порядок в файле — порядок в очереди повторения
export const readSeedCards = (): SeedCard[] =>
  seedCardsSchema.parse(JSON.parse(readFileSync(join(SEED_DIR, "cards.json"), "utf-8")));
