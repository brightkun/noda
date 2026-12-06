// Русское склонение по числу: plural(4, ["карточка", "карточки", "карточек"]) → "карточки"
export const plural = (n: number, forms: readonly [one: string, few: string, many: string]): string => {
  const lastTwo = Math.abs(n) % 100;
  const last = lastTwo % 10;

  if (lastTwo >= 11 && lastTwo <= 14) return forms[2];
  if (last === 1) return forms[0];
  if (last >= 2 && last <= 4) return forms[1];
  return forms[2];
};
