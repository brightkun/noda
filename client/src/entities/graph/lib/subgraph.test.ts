import { describe, expect, it } from "vitest";
import type { GraphData } from "../model/types";
import { localSubgraph } from "./subgraph";

// 1 → 2, 3 → 1, 1 → 4, 2 → 5, 5 → 6, 7 без связей
const data: GraphData = {
  nodes: [1, 2, 3, 4, 5, 6, 7].map((id) => ({ id, title: `n${id}`, tags: [] })),
  links: [
    { source: 1, target: 2 },
    { source: 3, target: 1 },
    { source: 1, target: 4 },
    { source: 2, target: 5 },
    { source: 5, target: 6 },
  ],
};

const ids = (graph: GraphData) => graph.nodes.map((node) => node.id).sort((a, b) => a - b);

describe("localSubgraph", () => {
  it("глубина 1: заметка и 3 соседа в обе стороны, ровно 4 узла", () => {
    const graph = localSubgraph(data, 1, 1);

    expect(ids(graph)).toEqual([1, 2, 3, 4]);
    expect(graph.links).toHaveLength(3);
  });

  it("глубина 2 добавляет соседей соседей и связи между ними", () => {
    const graph = localSubgraph(data, 1, 2);

    expect(ids(graph)).toEqual([1, 2, 3, 4, 5]);
    expect(graph.links).toContainEqual({ source: 2, target: 5 });
    expect(graph.links).not.toContainEqual({ source: 5, target: 6 });
  });

  it("связь между двумя соседями попадает в подграф", () => {
    const withTriangle: GraphData = { ...data, links: [...data.links, { source: 2, target: 4 }] };

    expect(localSubgraph(withTriangle, 1, 1).links).toContainEqual({ source: 2, target: 4 });
  });

  it("заметка без связей — один узел", () => {
    expect(localSubgraph(data, 7, 2)).toEqual({ nodes: [data.nodes[6]], links: [] });
  });

  it("неизвестная заметка — пустой граф", () => {
    expect(localSubgraph(data, 99, 1)).toEqual({ nodes: [], links: [] });
  });
});
