import { describe, expect, it } from "vitest";
import { safeNext } from "./safeNext";

describe("safeNext", () => {
  it("без параметра ведёт на главную", () => {
    expect(safeNext(null)).toBe("/");
    expect(safeNext("")).toBe("/");
  });

  it("пропускает путь внутри приложения вместе с query и hash", () => {
    expect(safeNext("/notes/12?edit=1#links")).toBe("/notes/12?edit=1#links");
  });

  it.each([
    ["абсолютный адрес", "https://evil.com"],
    ["путь без слеша в начале", "evil.com"],
    ["протокол-относительный адрес", "//evil.com"],
    ["обратный слеш", "/\\evil.com"],
    // Браузер выкидывает из URL табы и переводы строк: "/\t/evil.com" становится "//evil.com"
    ["таб между слешами", "/\t/evil.com"],
    ["перевод строки между слешами", "/\n/evil.com"],
    ["таб перед обратным слешем", "/\t\\evil.com"],
    ["адрес, который парсер URL не разбирает", "/\t/["],
  ])("не уводит на другой сайт: %s", (_name, raw) => {
    expect(safeNext(raw)).toBe("/");
  });
});
