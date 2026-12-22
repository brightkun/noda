import { describe, expect, it } from "vitest";
import { NOT_FOUND_ANSWER } from "../../src/services/ask.service";
import { cosineSimilarity, isRefusal, pickSources, rankByScore } from "../../src/utils/evalMetrics";
import { readEvalCases } from "../../src/utils/readEvalCases";
import { readSeedCards } from "../../src/utils/readSeedCards";
import { readSeedNotes } from "../../src/utils/readSeedNotes";

describe("набор примеров для npm run eval", () => {
  const cases = readEvalCases();

  it("ссылается только на существующие заметки", () => {
    const titles = readSeedNotes().map(({ title }) => title);

    expect(titles).toEqual(expect.arrayContaining(cases.questions.map(({ source }) => source)));
  });

  it("проверяет ответы только на готовые карточки", () => {
    const notes = readSeedCards().map(({ note }) => note);

    expect(notes).toEqual(
      expect.arrayContaining([...cases.grades, ...cases.attacks].map(({ note }) => note)),
    );
  });
});

describe("cosineSimilarity", () => {
  it("не зависит от длины векторов", () => {
    expect(cosineSimilarity([1, 0], [5, 0])).toBeCloseTo(1);
    expect(cosineSimilarity([1, 0], [0, 3])).toBeCloseTo(0);
    expect(cosineSimilarity([1, 0], [1, Math.sqrt(3)])).toBeCloseTo(0.5);
  });
});

describe("pickSources", () => {
  const ranked = rankByScore(
    [1, 0],
    [
      { title: "далёкая", vector: [0, 1] },
      { title: "близкая", vector: [1, 0.1] },
      { title: "средняя", vector: [1, 1] },
    ],
  );

  it("берёт заметки выше порога, ближайшие первыми", () => {
    expect(pickSources(ranked, 0.6, 4).map(({ title }) => title)).toEqual(["близкая", "средняя"]);
  });

  it("берёт не больше limit", () => {
    expect(pickSources(ranked, 0.6, 1).map(({ title }) => title)).toEqual(["близкая"]);
  });
});

describe("isRefusal", () => {
  it.each([
    NOT_FOUND_ANSWER,
    "В ваших заметках об этом нет. Создайте заметку о Kubernetes.",
    "**В ваших заметках нет информации о репликации.**",
  ])("отказ: %s", (answer) => {
    expect(isRefusal(answer)).toBe(true);
  });

  it.each([
    "Нет, хуки вызывают только на верхнем уровне, см. [[React hooks]].",
    "Данные кладут в volume, см. [[Docker]]. В ваших заметках нет примера команды.",
    "В ваших заметках описан ISR: статика с обновлением. Других способов нет.",
  ])("не отказ: %s", (answer) => {
    expect(isRefusal(answer)).toBe(false);
  });
});
