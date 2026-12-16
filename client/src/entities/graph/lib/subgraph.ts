import type { GraphData } from "../model/types";
import { buildNeighbors } from "./neighbors";

// Подграф вокруг заметки: она сама и все заметки не дальше depth шагов,
// направление ссылок не важно. Связи только между попавшими в подграф узлами.
// Считается на клиенте из общего графа: до сотен заметок это мгновенно
export const localSubgraph = (data: GraphData, centerId: number, depth: number): GraphData => {
  if (!data.nodes.some((node) => node.id === centerId)) return { nodes: [], links: [] };

  const neighbors = buildNeighbors(data.nodes, data.links);
  const included = new Set([centerId]);
  let frontier = [centerId];

  for (let step = 0; step < depth && frontier.length > 0; step += 1) {
    const next: number[] = [];
    for (const id of frontier) {
      for (const neighbor of neighbors.get(id) ?? []) {
        if (!included.has(neighbor)) {
          included.add(neighbor);
          next.push(neighbor);
        }
      }
    }
    frontier = next;
  }

  return {
    nodes: data.nodes.filter((node) => included.has(node.id)),
    links: data.links.filter((link) => included.has(link.source) && included.has(link.target)),
  };
};
