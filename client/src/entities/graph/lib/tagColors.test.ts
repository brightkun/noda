import { describe, expect, it } from "vitest";
import { GRAPH_PALETTES, groupColor } from "./graphColors";
import { buildTagColoring, colorGroup, countGroups, mainTag, OTHER_GROUP } from "./tagColors";

const freq = (entries: Record<string, number>) =>
  Object.entries(entries).map(([name, notesCount]) => ({ name, notesCount }));

describe("buildTagColoring", () => {
  it("топ по частоте, при равенстве по алфавиту, не больше 6", () => {
    const coloring = buildTagColoring(
      freq({ react: 2, основы: 5, async: 2, devops: 3, backend: 3, js: 3, sql: 1, git: 1 }),
    );

    expect(coloring.top).toEqual(["основы", "backend", "devops", "js", "async", "react"]);
    expect(coloring.rank.get("git")).toBe(6);
    expect(coloring.rank.get("sql")).toBe(7);
  });
});

describe("mainTag", () => {
  const coloring = buildTagColoring(freq({ a: 1, b: 3, c: 3 }));

  it("самый частый из тегов заметки, при равенстве по алфавиту", () => {
    expect(mainTag(["a", "c", "b"], coloring)).toBe("b");
    expect(mainTag(["a", "c"], coloring)).toBe("c");
  });

  it("не зависит от порядка тегов в заметке", () => {
    expect(mainTag(["c", "a"], coloring)).toBe(mainTag(["a", "c"], coloring));
  });

  it("без тегов и с неизвестными тегами главного нет", () => {
    expect(mainTag([], coloring)).toBeUndefined();
    expect(mainTag(["новый"], coloring)).toBeUndefined();
  });
});

describe("colorGroup", () => {
  const coloring = buildTagColoring(
    freq({ t1: 9, t2: 8, t3: 7, t4: 6, t5: 5, t6: 4, t7: 3 }),
  );

  it("топ-тег даёт свой номер, остальное в «другие»", () => {
    expect(colorGroup(["t3", "t7"], coloring)).toBe(2);
    expect(colorGroup(["t7"], coloring)).toBe(OTHER_GROUP);
    expect(colorGroup([], coloring)).toBe(OTHER_GROUP);
  });

});

describe("countGroups", () => {
  it("каждая заметка попадает ровно в одну группу", () => {
    const coloring = buildTagColoring(freq({ a: 2, b: 1 }));
    const nodes = [
      { id: 1, title: "1", tags: ["a", "b"] },
      { id: 2, title: "2", tags: ["b"] },
      { id: 3, title: "3", tags: [] },
    ];

    expect(countGroups(nodes, coloring)).toEqual([1, 1, 0, 0, 0, 0, 1]);
  });
});

describe("палитра", () => {
  it.each(["dark", "light"] as const)("%s: 6 разных цветов, «другие» отличаются от них", (theme) => {
    const palette = GRAPH_PALETTES[theme];
    const colors = Array.from({ length: OTHER_GROUP + 1 }, (_, group) => groupColor(group, palette));

    expect(new Set(colors).size).toBe(OTHER_GROUP + 1);
    expect(colors[OTHER_GROUP]).toBe(palette.node);
  });
});
