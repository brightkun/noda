import type { GraphNode } from "../model/types";

// Частота тега по всей базе: из /tags, а не из графа, который может быть отфильтрован
export type TagFrequency = { name: string; notesCount: number };

// Свой цвет у 6 самых частых тегов, остальные заметки в группе «другие»
export const TOP_TAGS = 6;
export const OTHER_GROUP = TOP_TAGS;

export type TagColoring = {
  // топ-теги по порядку: индекс тега = номер группы и цвета
  top: string[];
  // место каждого тега в общем порядке: меньше = чаще (при равенстве по алфавиту)
  rank: Map<string, number>;
};

export const buildTagColoring = (tags: readonly TagFrequency[]): TagColoring => {
  const sorted = [...tags].sort(
    (a, b) => b.notesCount - a.notesCount || a.name.localeCompare(b.name, "ru"),
  );

  return {
    top: sorted.slice(0, TOP_TAGS).map((tag) => tag.name),
    rank: new Map(sorted.map((tag, index) => [tag.name, index])),
  };
};

// Главный тег заметки: самый частый в базе из её тегов
export const mainTag = (
  noteTags: readonly string[],
  coloring: TagColoring,
): string | undefined => {
  let best: string | undefined;
  let bestRank = Infinity;
  for (const tag of noteTags) {
    const rank = coloring.rank.get(tag);
    if (rank !== undefined && rank < bestRank) {
      best = tag;
      bestRank = rank;
    }
  }
  return best;
};

// Номер группы цвета: 0–5 для топ-тегов, OTHER_GROUP для остальных и заметок без тегов.
// Если главный тег не в топе, то и других тегов из топа у заметки нет: главный самый частый
export const colorGroup = (noteTags: readonly string[], coloring: TagColoring): number => {
  const tag = mainTag(noteTags, coloring);
  const index = tag === undefined ? -1 : coloring.top.indexOf(tag);

  return index === -1 ? OTHER_GROUP : index;
};

// Сколько заметок в каждой группе: индекс массива = номер группы
export const countGroups = (
  nodes: readonly GraphNode[],
  coloring: TagColoring,
): number[] => {
  const counts = new Array<number>(OTHER_GROUP + 1).fill(0);
  for (const node of nodes) counts[colorGroup(node.tags, coloring)]! += 1;
  return counts;
};
