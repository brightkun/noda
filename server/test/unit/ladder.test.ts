import { describe, expect, it } from "vitest";
import { nextIntervalDays, PASS_SCORE } from "../../src/utils/ladder";

describe("nextIntervalDays", () => {
  it("верный ответ поднимает карточку по лесенке 1 → 3 → 7", () => {
    expect(nextIntervalDays(0, 5)).toBe(1);
    expect(nextIntervalDays(1, 5)).toBe(3);
    expect(nextIntervalDays(3, 5)).toBe(7);
  });

  it("на верхней ступени интервал больше не растёт", () => {
    expect(nextIntervalDays(7, 5)).toBe(7);
  });

  it("неверный ответ возвращает на 1 день", () => {
    expect(nextIntervalDays(7, 1)).toBe(1);
  });

  it(`оценка ${PASS_SCORE} уже верный ответ, на единицу меньше — ещё нет`, () => {
    expect(nextIntervalDays(1, PASS_SCORE)).toBe(3);
    expect(nextIntervalDays(1, PASS_SCORE - 1)).toBe(1);
  });
});
