import { describe, expect, it } from "vitest";
import { extractLinkTitles, extractTags, renameLinks } from "../../src/utils/parseNote";

describe("extractLinkTitles", () => {
  it("находит ссылки в нижнем регистре, без пробелов по краям и без повторов", () => {
    const body = "См. [[Замыкания]] и [[ Event Loop ]], потом снова [[замыкания]]";

    expect(extractLinkTitles(body)).toEqual(["замыкания", "event loop"]);
  });

  it("не считает ссылками примеры в коде", () => {
    const body = [
      "Настоящая: [[Промисы]]",
      "Инлайн: `[[Не ссылка]]`",
      "```md",
      "[[Тоже не ссылка]]",
      "```",
    ].join("\n");

    expect(extractLinkTitles(body)).toEqual(["промисы"]);
  });

  it("пропускает пустую ссылку", () => {
    expect(extractLinkTitles("[[   ]] и [[Тема]]")).toEqual(["тема"]);
  });

  it("находит ссылку после незакрытых скобок", () => {
    expect(extractLinkTitles("[[начал и бросил, [[Тема]] и [[[Промисы]]]")).toEqual(["тема", "промисы"]);
  });

  // Раньше такой текст занимал сервер на 5 секунд: время росло как квадрат длины
  it("быстро разбирает текст из одних открывающих скобок", () => {
    const body = "[[".repeat(49_000);
    const startedAt = performance.now();

    expect(extractLinkTitles(body)).toEqual([]);
    expect(renameLinks(body, "Тема", "Другая")).toBe(body);
    expect(performance.now() - startedAt).toBeLessThan(500);
  });
});

describe("extractTags", () => {
  it("находит теги в начале строки и после пробела, в нижнем регистре и без повторов", () => {
    const body = "#JS основы\nтема #замыкания и снова #js";

    expect(extractTags(body)).toEqual(["js", "замыкания"]);
  });

  it("не считает тегами заголовок, номер и решётку внутри слова", () => {
    expect(extractTags("# Заголовок\nзадача #1\nissue#42")).toEqual([]);
  });

  it("не считает тегами решётку в коде", () => {
    expect(extractTags("`#private` и\n```\n#define X\n```\n#c")).toEqual(["c"]);
  });
});

describe("renameLinks", () => {
  it("меняет ссылку без учёта регистра и пробелов по краям, остальные не трогает", () => {
    const body = "[[старое]], [[ СТАРОЕ ]] и [[Другое]]";

    expect(renameLinks(body, "Старое", "Новое")).toBe("[[Новое]], [[Новое]] и [[Другое]]");
  });

  it("не трогает ссылки в коде", () => {
    const body = "[[Старое]] `[[Старое]]`\n```\n[[Старое]]\n```";

    expect(renameLinks(body, "Старое", "Новое")).toBe(
      "[[Новое]] `[[Старое]]`\n```\n[[Старое]]\n```",
    );
  });

  it("вставляет новое название как есть, даже если в нём $& и $1", () => {
    expect(renameLinks("[[Старое]]", "Старое", "Цена $& и $1")).toBe("[[Цена $& и $1]]");
  });
});
