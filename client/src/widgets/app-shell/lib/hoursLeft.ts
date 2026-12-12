const HOUR_MS = 60 * 60 * 1000;

// Сколько целых часов осталось до даты, с округлением вверх: за 30 минут
// до удаления плашка пишет «через 1 ч», а не «через 0 ч»
export const hoursLeft = (iso: string, now: number): number =>
  Math.max(1, Math.ceil((new Date(iso).getTime() - now) / HOUR_MS));
