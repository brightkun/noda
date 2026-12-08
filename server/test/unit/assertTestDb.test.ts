import { describe, expect, it } from "vitest";
import { assertTestDb } from "../assertTestDb";

describe("assertTestDb", () => {
  it("пропускает базу с именем на _test", () => {
    expect(() => assertTestDb("noda_test")).not.toThrow();
  });

  it("отказывает рабочей базе, похожему имени и пустому значению", () => {
    expect(() => assertTestDb("noda")).toThrow(/_test/);
    expect(() => assertTestDb("noda_test_backup")).toThrow(/_test/);
    expect(() => assertTestDb(undefined)).toThrow(/_test/);
  });
});
