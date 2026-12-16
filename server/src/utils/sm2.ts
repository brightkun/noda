// Интервальное повторение по SM-2. Оценка AI от 0 до 5 — качество ответа q.

// Оценка от 3 и выше считается верным ответом
export const PASS_SCORE = 3;
export const MIN_EASE = 1.3;
// Потолок интервала, 100 лет (как максимум по умолчанию в Anki). Без него серия пятёрок
// растит интервал экспоненциально: за 16 ответов due_at выходит за пределы timestamptz
export const MAX_INTERVAL_DAYS = 36_500;

export type Sm2State = {
  // успешных ответов подряд
  repetitions: number;
  // дней до следующего показа, 0 у карточки, на которую ещё не отвечали
  intervalDays: number;
  ease: number;
};

// ease хранится в колонке real: 2.6 читается как 2.5999999. Все шаги ease кратны 0.02,
// поэтому округление до сотых возвращает точное значение и не сдвигает округление интервала
const roundEase = (ease: number): number => Math.round(ease * 100) / 100;

export const nextSm2 = (state: Sm2State, score: number): Sm2State => {
  const ease = roundEase(state.ease);
  const miss = 5 - score;
  const nextEase = Math.max(MIN_EASE, roundEase(ease + 0.1 - miss * (0.08 + miss * 0.02)));

  if (score < PASS_SCORE) {
    return { repetitions: 0, intervalDays: 1, ease: nextEase };
  }

  // интервал считается по ease до пересчёта
  const intervalDays =
    state.repetitions === 0
      ? 1
      : state.repetitions === 1
        ? 6
        : Math.min(MAX_INTERVAL_DAYS, Math.round(state.intervalDays * ease));

  return { repetitions: state.repetitions + 1, intervalDays, ease: nextEase };
};
