import { describe, expect, it } from "vitest";
import { hoursLeft } from "./hoursLeft";

const NOW = Date.parse("2026-12-12T00:00:00Z");

describe("hoursLeft", () => {
  it("сразу после создания песочницы — 24 часа", () => {
    expect(hoursLeft("2026-12-13T00:00:00Z", NOW)).toBe(24);
  });

  it("неполный час округляется вверх", () => {
    expect(hoursLeft("2026-12-12T05:01:00Z", NOW)).toBe(6);
    expect(hoursLeft("2026-12-12T00:30:00Z", NOW)).toBe(1);
  });

  it("срок прошёл, а очистка ещё не дошла: не меньше 1", () => {
    expect(hoursLeft("2026-12-11T23:00:00Z", NOW)).toBe(1);
  });
});
