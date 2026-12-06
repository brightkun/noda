import { plural } from "./plural";

const DAY_MS = 24 * 60 * 60 * 1000;

// «через 3 дня» для даты следующего повторения
export const formatDueIn = (iso: string): string => {
  const days = Math.max(1, Math.round((new Date(iso).getTime() - Date.now()) / DAY_MS));

  return `через ${days} ${plural(days, ["день", "дня", "дней"])}`;
};
