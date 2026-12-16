import type { GraphLink, GraphNode } from "../model/types";

// Соседи каждого узла в обе стороны: для подсветки связей при наведении
// и (в F3) для подграфа вокруг заметки
export const buildNeighbors = (
  nodes: readonly GraphNode[],
  links: readonly GraphLink[],
): Map<number, Set<number>> => {
  const map = new Map<number, Set<number>>();
  for (const node of nodes) map.set(node.id, new Set());
  for (const { source, target } of links) {
    map.get(source)?.add(target);
    map.get(target)?.add(source);
  }
  return map;
};

// После того как граф начал считаться, библиотека заменяет source/target объектами узлов
export const linkEndId = (
  end: number | string | { id?: number | string } | undefined,
): number | undefined => {
  const id = typeof end === "object" ? end.id : end;

  return typeof id === "number" ? id : undefined;
};
