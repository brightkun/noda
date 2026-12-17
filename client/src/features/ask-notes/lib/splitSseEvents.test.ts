import { describe, expect, it } from "vitest";
import { splitSseEvents } from "./splitSseEvents";

describe("splitSseEvents", () => {
  it("разбирает готовые события, неполный хвост возвращает в rest", () => {
    const { events, rest } = splitSseEvents(
      'event: sources\ndata: {"sources":[]}\n\nevent: delta\ndata: {"text":"При',
    );

    expect(events).toEqual([{ event: "sources", data: '{"sources":[]}' }]);
    expect(rest).toBe('event: delta\ndata: {"text":"При');
  });

  it("хвост, дополненный следующим куском, становится событием", () => {
    const first = splitSseEvents('event: delta\ndata: {"text":"При');
    const second = splitSseEvents(`${first.rest}вет"}\n\n`);

    expect(second).toEqual({ events: [{ event: "delta", data: '{"text":"Привет"}' }], rest: "" });
  });

  it("понимает \\r\\n, без event: даёт message, блок без data пропускает", () => {
    const { events } = splitSseEvents(": ping\r\n\r\ndata: 1\r\n\r\n");

    expect(events).toEqual([{ event: "message", data: "1" }]);
  });
});
