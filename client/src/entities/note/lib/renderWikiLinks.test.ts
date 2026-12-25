import { describe, expect, it } from "vitest";
import { MISSING_LINK_HREF, renderWikiLinks } from "./renderWikiLinks";

const links = [
  { id: 3, title: "Замыкания" },
  { id: 7, title: "Event Loop" },
];

describe("renderWikiLinks", () => {
  it("превращает ссылку на заметку в markdown-ссылку на её страницу", () => {
    expect(renderWikiLinks("См. [[Замыкания]]", links)).toBe("См. [Замыкания](/notes/3)");
  });

  it("сопоставляет без учёта регистра и пробелов по краям, текст ссылки оставляет как написан", () => {
    expect(renderWikiLinks("[[ event loop ]]", links)).toBe("[event loop](/notes/7)");
  });

  it("ссылку на несуществующую заметку помечает #missing", () => {
    expect(renderWikiLinks("[[Промисы]]", links)).toBe(`[Промисы](${MISSING_LINK_HREF})`);
  });

  it("находит ссылку после незакрытых скобок", () => {
    expect(renderWikiLinks("[[начал, [[Замыкания]]", links)).toBe("[[начал, [Замыкания](/notes/3)");
  });

  it("не трогает ссылки в коде", () => {
    const body = "`[[Замыкания]]`\n```\n[[Замыкания]]\n```";

    expect(renderWikiLinks(body, links)).toBe(body);
  });
});
