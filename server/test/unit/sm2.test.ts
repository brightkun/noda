import { describe, expect, it } from "vitest";
import { MAX_INTERVAL_DAYS, MIN_EASE, nextSm2, PASS_SCORE, type Sm2State } from "../../src/utils/sm2";

const NEW_CARD: Sm2State = { repetitions: 0, intervalDays: 0, ease: 2.5 };

// прогоняет серию оценок и возвращает состояние после каждой
const run = (scores: number[], start: Sm2State = NEW_CARD): Sm2State[] => {
  const states: Sm2State[] = [];
  let state = start;
  for (const score of scores) {
    state = nextSm2(state, score);
    states.push(state);
  }
  return states;
};

describe("nextSm2", () => {
  it("ответы 5, 5, 5, 5 дают интервалы 1, 6, 16, 45 дней", () => {
    expect(run([5, 5, 5, 5]).map((s) => s.intervalDays)).toEqual([1, 6, 16, 45]);
  });

  it("выученная карточка уходит дальше 7 дней", () => {
    expect(run([4, 4, 4]).map((s) => s.intervalDays)).toEqual([1, 6, 15]);
  });

  it("ответ ниже 3 сбрасывает на 1 день, дальше снова 1, 6, …", () => {
    const states = run([5, 5, 5, 2, 5, 5]);

    expect(states.map((s) => s.intervalDays)).toEqual([1, 6, 16, 1, 1, 6]);
    expect(states[3]?.repetitions).toBe(0);
  });

  it("при серии нулевых оценок ease не опускается ниже 1.3", () => {
    const states = run([0, 0, 0, 0, 0]);

    expect(states.map((s) => s.ease)).toEqual([1.7, MIN_EASE, MIN_EASE, MIN_EASE, MIN_EASE]);
  });

  it("ease меняется по формуле SM-2 для каждой оценки", () => {
    const easeAfter = (score: number) => nextSm2(NEW_CARD, score).ease;

    expect([0, 1, 2, 3, 4, 5].map(easeAfter)).toEqual([1.7, 1.96, 2.18, 2.36, 2.5, 2.6]);
  });

  it("интервал считается по ease до пересчёта", () => {
    // ease 2.5, после оценки 3 станет 2.36, а интервал берётся по 2.5: 10 × 2.5 = 25
    const next = nextSm2({ repetitions: 2, intervalDays: 10, ease: 2.5 }, 3);

    expect(next.intervalDays).toBe(25);
    expect(next.ease).toBe(2.36);
  });

  it("ease из колонки real (2.7999999) не сдвигает округление", () => {
    const fromDb = Math.fround(2.8);

    expect(fromDb).not.toBe(2.8);
    expect(nextSm2({ repetitions: 3, intervalDays: 16, ease: fromDb }, 5)).toEqual({
      repetitions: 4,
      intervalDays: 45,
      ease: 2.9,
    });
  });

  it("интервал не растёт выше потолка при бесконечной серии пятёрок", () => {
    const states = run(Array.from({ length: 60 }, () => 5));

    expect(Math.max(...states.map((s) => s.intervalDays))).toBe(MAX_INTERVAL_DAYS);
    expect(states.at(-1)?.intervalDays).toBe(MAX_INTERVAL_DAYS);
  });

  it(`оценка ${PASS_SCORE} уже верный ответ, на единицу меньше — ещё нет`, () => {
    expect(nextSm2(NEW_CARD, PASS_SCORE).repetitions).toBe(1);
    expect(nextSm2({ repetitions: 1, intervalDays: 1, ease: 2.5 }, PASS_SCORE - 1)).toMatchObject({
      repetitions: 0,
      intervalDays: 1,
    });
  });
});
