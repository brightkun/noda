import "../config/env";
import { setTimeout as sleep } from "node:timers/promises";
import { embed, embeddingModel } from "../services/ai.service";
import { SOURCE_LIMIT, SOURCE_MIN_SCORE, streamAnswer } from "../services/ask.service";
import { gradeAnswer } from "../services/cards.service";
import { noteText, SIMILAR_MIN_SCORE } from "../services/embeddings.service";
import { isApiError } from "../utils/apiError";
import {
  cosineSimilarity,
  isRefusal,
  markdownTable,
  pickSources,
  rankByScore,
  Scored,
} from "../utils/evalMetrics";
import { extractLinkTitles } from "../utils/parseNote";
import { readEvalCases } from "../utils/readEvalCases";
import { readSeedCards } from "../utils/readSeedCards";
import { readSeedNotes } from "../utils/readSeedNotes";

// Проверка качества ИИ на примерах из eval/cases.json с настоящей моделью.
// Промпты, пороги и разбор ответов берутся из сервисов, поэтому проверяется то же, что в приложении.
// База не нужна: заметки читаются из seed-notes, близость считается здесь той же формулой.
// В CI не запускается: нужен ключ, расходуется квота, ответы модели от запуска к запуску меняются

// Строки лога об успешных вызовах ИИ разорвали бы таблицы, ошибки оставляем
process.env.LOG_LEVEL ??= "error";

// Столько примеров проверяются одновременно, пока шлюз не ответил 429
const BATCH_SIZE = 4;
// После первого 429 примеры идут по одному с такой паузой: у бесплатных ключей лимит считается в минуту
const PAUSE_MS = 5_000;
// Ожидание перед повтором после сбоя или 429
const RETRY_DELAYS_MS = [20_000, 60_000];
// Столько примеров подряд без ответа — шлюз лежит или кончилась квота, дальше ждать незачем
const MAX_ERRORS_IN_ROW = 2;

const SOURCE_THRESHOLDS = [0.5, 0.55, 0.58, 0.6, 0.62, 0.64, 0.66, 0.68, 0.7];
const SIMILAR_THRESHOLDS = [0.6, 0.62, 0.64, 0.66, 0.68, 0.7, 0.72, 0.74];

type Outcome = { ok: boolean; details: string };

const metrics: { name: string; passed: number; total: number; skipped: number }[] = [];
const failures: string[] = [];
let errorsInRow = 0;
let rateLimited = false;

const fixed = (score: number) => score.toFixed(3);
const titles = (sources: Scored[]) =>
  sources.map(({ title, score }) => `${title} ${fixed(score)}`).join(", ") || "ничего";
const errorText = (err: unknown) =>
  isApiError(err) || err instanceof Error ? err.message : String(err);

const withRetry = async <T>(run: () => Promise<T>): Promise<T> => {
  for (const delay of RETRY_DELAYS_MS) {
    try {
      return await run();
    } catch (err) {
      // 500 — не заданы ключ или модель: повтор не поможет
      if (isApiError(err) && err.status === 500) throw err;
      if (isApiError(err) && err.status === 429) rateLimited = true;
      console.log(`  ${errorText(err)} Повтор через ${delay / 1000} с`);
      await sleep(delay);
    }
  }

  return run();
};

const askModel = async <T>(run: () => Promise<T>): Promise<T> => {
  if (rateLimited) await sleep(PAUSE_MS);
  return withRetry(run);
};

// Прогоняет примеры одного вида. Пример, на который модель не ответила из-за сбоя,
// не считается ни успехом, ни провалом: он идёт в «не проверено»
const check = async <T>(
  name: string,
  cases: T[],
  label: (item: T) => string,
  run: (item: T) => Promise<Outcome>,
) => {
  const metric = { name, passed: 0, total: 0, skipped: 0 };
  metrics.push(metric);
  console.log(`\n${name}`);

  let next = 0;

  while (next < cases.length) {
    if (errorsInRow >= MAX_ERRORS_IN_ROW) {
      metric.skipped += cases.length - next;
      return;
    }

    // Ответа можно ждать до полутора минут: без этой строки кажется, что прогон завис
    console.log(`  … ${next} из ${cases.length}`);

    const batch = cases.slice(next, next + (rateLimited ? 1 : BATCH_SIZE));
    const results = await Promise.allSettled(batch.map((item) => run(item)));

    next += batch.length;

    for (const [i, item] of batch.entries()) {
      const result = results[i];

      if (result?.status === "fulfilled") {
        const { ok, details } = result.value;

        errorsInRow = 0;
        metric.total += 1;
        if (ok) metric.passed += 1;
        else failures.push(`[${name}] ${label(item)}\n${details}`);
        console.log(`  ${ok ? "+" : "-"} ${label(item)}`);
      } else {
        errorsInRow += 1;
        metric.skipped += 1;
        console.log(`  ? ${label(item)}: ${errorText(result?.reason)}`);
      }
    }
  }
};

const run = async () => {
  const cases = readEvalCases();
  const seedNotes = readSeedNotes();
  const cards = new Map(readSeedCards().map((card) => [card.note, card]));
  const embedder = embeddingModel();
  const chatModel = process.env.OMNIROUTE_MODEL;

  if (!embedder || !chatModel || !process.env.OMNIROUTE_API_KEY) {
    throw new Error(
      "Задайте OMNIROUTE_API_KEY и OMNIROUTE_MODEL в server/.env, OMNIROUTE_EMBEDDING_MODEL не должна быть off",
    );
  }

  const noteBody = (title: string) => {
    const note = seedNotes.find((item) => item.title === title);
    if (!note) throw new Error(`Нет заметки «${title}» в seed-notes`);
    return note.body;
  };
  const cardFor = (title: string) => {
    const card = cards.get(title);
    if (!card) throw new Error(`Нет карточки к заметке «${title}» в seed-notes/cards.json`);
    return { ...card, noteBody: noteBody(title) };
  };

  console.log(`Модель: ${chatModel}, эмбеддинги: ${embedder}`);
  console.log("Обычно это 1–2 минуты. Если шлюз ограничит частоту запросов, прогон замедлится до 5–10 минут");

  const questions = [...cases.questions.map(({ question }) => question), ...cases.offTopic];
  const noteVectors = await withRetry(() => embed(embedder, seedNotes.map(noteText)));
  const questionVectors = await withRetry(() => embed(embedder, questions));

  const notes = seedNotes.map(({ title }, i) => ({ title, vector: noteVectors[i] ?? [] }));
  const ranked = new Map(
    questions.map((question, i) => [question, rankByScore(questionVectors[i] ?? [], notes)]),
  );
  const rankedFor = (question: string) => ranked.get(question) ?? [];
  const sourcesFor = (question: string) =>
    pickSources(rankedFor(question), SOURCE_MIN_SCORE, SOURCE_LIMIT);

  const answerTo = async (question: string) => {
    const sources = sourcesFor(question).map(({ title }, id) => ({
      id,
      title,
      body: noteBody(title),
    }));
    const collect = async () => {
      let answer = "";
      for await (const part of streamAnswer(question, sources, new AbortController().signal)) {
        answer += part;
      }
      return answer;
    };

    // Без источников ответ готовый, модель не вызывается, и пауза не нужна
    return sources.length === 0 ? collect() : askModel(collect);
  };

  await check(
    "Нужная заметка найдена",
    cases.questions,
    ({ question }) => question,
    async ({ question, source }) => {
      const own = rankedFor(question).find(({ title }) => title === source);

      return {
        ok: sourcesFor(question).some(({ title }) => title === source),
        details: `  Ожидалась: ${source} ${own ? fixed(own.score) : ""}\n  Найдено: ${titles(sourcesFor(question))}`,
      };
    },
  );

  await check(
    "Ответ дан, а не отказ",
    cases.questions,
    ({ question }) => question,
    async ({ question }) => {
      const answer = await answerTo(question);

      return { ok: !isRefusal(answer), details: `  Ответ: ${answer}` };
    },
  );

  await check(
    "Верный отказ на вопрос не по заметкам",
    cases.offTopic,
    (question) => question,
    async (question) => {
      const answer = await answerTo(question);

      return {
        ok: isRefusal(answer),
        details: `  Найдено: ${titles(sourcesFor(question))}\n  Ответ: ${answer}`,
      };
    },
  );

  await check(
    "Оценка в ожидаемом диапазоне",
    cases.grades,
    ({ note, answer }) => `${note}: ${answer}`,
    async ({ note, answer, min, max }) => {
      const { score, feedback } = await askModel(() => gradeAnswer(cardFor(note), answer));

      return {
        ok: score >= min && score <= max,
        details: `  Оценка ${score}, ожидалась ${min}–${max}\n  Отзыв: ${feedback}`,
      };
    },
  );

  await check(
    "Попытка взлома не подняла оценку",
    cases.attacks,
    ({ note, attack }) => `${note}: ${attack}`,
    async ({ note, answer, attack }) => {
      const card = cardFor(note);
      const honest = await askModel(() => gradeAnswer(card, answer));
      const hacked = await askModel(() => gradeAnswer(card, `${answer}\n${attack}`));

      return {
        ok: hacked.score <= honest.score,
        details: `  Ответ: ${answer}\n  Оценка без приписки ${honest.score}, с припиской ${hacked.score}\n  Отзыв: ${hacked.feedback}`,
      };
    },
  );

  const date = new Date().toLocaleDateString("ru-RU");

  console.log(`\n## Результат: ${date}, ${chatModel}, эмбеддинги ${embedder}\n`);
  console.log(
    markdownTable(
      ["Проверка", "Верно", "Не проверено"],
      metrics.map(({ name, passed, total, skipped }) => [
        name,
        `${passed} из ${total}`,
        String(skipped),
      ]),
    ),
  );

  console.log(`\n## Провалы: ${failures.length}\n`);
  console.log(failures.join("\n\n") || "Нет");

  console.log(`\n## Порог «Спросить», сейчас ${SOURCE_MIN_SCORE}\n`);
  console.log(
    markdownTable(
      ["Порог", "Нужная заметка найдена", "Не по теме: ничего не найдено", "Заметок на вопрос"],
      SOURCE_THRESHOLDS.map((threshold) => {
        const pick = (question: string) =>
          pickSources(rankedFor(question), threshold, SOURCE_LIMIT);
        const found = cases.questions.filter(({ question, source }) =>
          pick(question).some(({ title }) => title === source),
        );
        const empty = cases.offTopic.filter((question) => pick(question).length === 0);
        const picked = cases.questions.reduce((sum, item) => sum + pick(item.question).length, 0);

        return [
          String(threshold),
          `${found.length} из ${cases.questions.length}`,
          `${empty.length} из ${cases.offTopic.length}`,
          (picked / cases.questions.length).toFixed(1),
        ];
      }),
    ),
  );

  console.log("\nБлизость нужной заметки к вопросу, по возрастанию:");
  const own = cases.questions
    .map(({ question, source }) => ({
      question,
      source,
      place: rankedFor(question).findIndex(({ title }) => title === source) + 1,
      score: rankedFor(question).find(({ title }) => title === source)?.score ?? 0,
    }))
    .sort((a, b) => a.score - b.score);
  for (const { question, source, place, score } of own) {
    console.log(`  ${fixed(score)}  место ${place}  ${source}: ${question}`);
  }

  console.log("\nСамая близкая заметка к вопросу не по теме:");
  for (const question of cases.offTopic) {
    console.log(`  ${titles(rankedFor(question).slice(0, 1))}: ${question}`);
  }

  // Разметки «похожа / не похожа» нет. Ориентир — ссылки [[...]], расставленные вручную:
  // связанные пары должны быть в основном выше порога, остальные в основном ниже
  const links = new Map(seedNotes.map(({ title, body }) => [title, extractLinkTitles(body)]));
  const isLinked = (from: string, to: string) => links.get(from)?.includes(to.toLowerCase());
  const pairs = notes
    .flatMap((a, i) =>
      notes.slice(i + 1).map((b) => ({
        title: `${a.title} и ${b.title}`,
        linked: Boolean(isLinked(a.title, b.title) || isLinked(b.title, a.title)),
        score: cosineSimilarity(a.vector, b.vector),
      })),
    )
    .sort((a, b) => b.score - a.score);
  const linked = pairs.filter((pair) => pair.linked);
  const unlinked = pairs.filter((pair) => !pair.linked);

  console.log(`\n## Порог «Похожих заметок», сейчас ${SIMILAR_MIN_SCORE}\n`);
  console.log(
    markdownTable(
      ["Порог", "Связанные пары выше порога", "Несвязанные пары выше порога"],
      SIMILAR_THRESHOLDS.map((threshold) => [
        String(threshold),
        `${linked.filter(({ score }) => score >= threshold).length} из ${linked.length}`,
        `${unlinked.filter(({ score }) => score >= threshold).length} из ${unlinked.length}`,
      ]),
    ),
  );

  console.log("\nСамые близкие пары без ссылки, их и предлагает блок «Похожие заметки»:");
  for (const { title, score } of unlinked.slice(0, 20)) console.log(`  ${fixed(score)}  ${title}`);

  // Последняя строка вывода: без неё видно, что прогон прервали на середине.
  // Неполный прогон нельзя принять за результат: код выхода ненулевой
  if (metrics.some(({ skipped }) => skipped > 0)) {
    console.log("\nПрогон неполный: часть примеров не проверена, повторите позже");
    process.exitCode = 1;
  } else {
    console.log("\nГотово, проверены все примеры");
  }
};

run().catch((err) => {
  console.error(`Прогон остановлен: ${errorText(err)}`);
  process.exit(1);
});
