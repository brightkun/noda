export type Scored = { title: string; score: number };

// То же, что 1 - (a <=> b) в pgvector
export const cosineSimilarity = (a: number[], b: number[]): number => {
  let dot = 0;
  let normA = 0;
  let normB = 0;

  for (const [i, x] of a.entries()) {
    const y = b[i] ?? 0;
    dot += x * y;
    normA += x * x;
    normB += y * y;
  }

  return dot / Math.sqrt(normA * normB);
};

// Все заметки по убыванию близости к вопросу
export const rankByScore = (
  vector: number[],
  notes: { title: string; vector: number[] }[],
): Scored[] =>
  notes
    .map((note) => ({ title: note.title, score: cosineSimilarity(vector, note.vector) }))
    .sort((a, b) => b.score - a.score);

// Отбор как в SQL из ask.service: порог, потом не больше limit ближайших
export const pickSources = (ranked: Scored[], minScore: number, limit: number): Scored[] =>
  ranked.filter(({ score }) => score >= minScore).slice(0, limit);

// Отказ — ответ, который начинается с «В ваших заметках … нет»: так велит промпт
// и так же начинается NOT_FOUND_ANSWER. Та же фраза в середине ответа — это оговорка, не отказ
export const isRefusal = (answer: string): boolean =>
  /^\P{L}*в ваших заметках[^.!?\n]*\sнет(?!\p{L})/iu.test(answer);

export const markdownTable = (header: string[], rows: string[][]): string =>
  [header, header.map(() => "---"), ...rows].map((row) => `| ${row.join(" | ")} |`).join("\n");
