import { describe, expect, it } from "vitest";
import { buildNeighbors, linkEndId } from "./neighbors";

const node = (id: number) => ({ id, title: `n${id}`, tags: [] });

describe("buildNeighbors", () => {
  it("связь видна с обеих сторон", () => {
    const map = buildNeighbors([node(1), node(2), node(3)], [{ source: 1, target: 2 }]);

    expect([...map.get(1)!]).toEqual([2]);
    expect([...map.get(2)!]).toEqual([1]);
    expect(map.get(3)?.size).toBe(0);
  });

  it("встречные ссылки дают одного соседа", () => {
    const map = buildNeighbors(
      [node(1), node(2)],
      [
        { source: 1, target: 2 },
        { source: 2, target: 1 },
      ],
    );

    expect(map.get(1)?.size).toBe(1);
  });

  it("связь с узлом не из списка не создаёт его", () => {
    const map = buildNeighbors([node(1)], [{ source: 1, target: 9 }]);

    expect(map.has(9)).toBe(false);
    expect([...map.get(1)!]).toEqual([9]);
  });
});

describe("linkEndId", () => {
  it("берёт id и из числа, и из объекта узла", () => {
    expect(linkEndId(5)).toBe(5);
    expect(linkEndId({ id: 7 })).toBe(7);
  });

  it("строки и пустые концы не считает id", () => {
    expect(linkEndId("5")).toBeUndefined();
    expect(linkEndId({})).toBeUndefined();
    expect(linkEndId(undefined)).toBeUndefined();
  });
});
