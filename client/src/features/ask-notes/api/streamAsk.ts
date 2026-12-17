import { z } from "zod";
import type { NoteRef } from "@/entities/note";
import { redirectToLogin } from "@/shared/api/http";
import { splitSseEvents, SseEvent } from "../lib/splitSseEvents";

export type AskEvent =
  | { type: "sources"; sources: NoteRef[] }
  | { type: "delta"; text: string }
  | { type: "done" }
  | { type: "error"; message: string };

const sourcesSchema = z.object({
  sources: z.array(z.object({ id: z.number(), title: z.string() })),
});
const deltaSchema = z.object({ text: z.string() });
const errorSchema = z.object({ message: z.string() });

const SERVER_DOWN = "Сервер не отвечает. Попробуйте ещё раз чуть позже.";

// JSON.parse даёт unknown: форму каждого события проверяем схемой.
// Незнакомые и битые события пропускаем
const toAskEvent = ({ event, data }: SseEvent): AskEvent | null => {
  let json: unknown;
  try {
    json = JSON.parse(data);
  } catch {
    return null;
  }

  switch (event) {
    case "sources": {
      const parsed = sourcesSchema.safeParse(json);
      return parsed.success ? { type: "sources", sources: parsed.data.sources } : null;
    }
    case "delta": {
      const parsed = deltaSchema.safeParse(json);
      return parsed.success ? { type: "delta", text: parsed.data.text } : null;
    }
    case "done":
      return { type: "done" };
    case "error": {
      const parsed = errorSchema.safeParse(json);
      return { type: "error", message: parsed.success ? parsed.data.message : SERVER_DOWN };
    }
    default:
      return null;
  }
};

// Вопрос к заметкам, ответ приходит потоком (SSE) и отдаётся в onEvent по событиям.
// Здесь fetch, а не axios: axios в браузере не умеет читать ответ по кускам.
// EventSource тоже не подходит: он умеет только GET, а вопрос уходит в теле POST
export const streamAsk = async (
  question: string,
  signal: AbortSignal,
  onEvent: (event: AskEvent) => void,
): Promise<void> => {
  let response: Response;
  try {
    response = await fetch("/api/ask", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ question }),
      signal,
    });
  } catch (err) {
    if (signal.aborted) throw err;
    throw new Error(SERVER_DOWN);
  }

  if (response.status === 401) {
    redirectToLogin();
    throw new Error("Сессия истекла. Войдите снова.");
  }

  // До начала потока ошибки приходят обычным JSON с message, как в остальном API
  if (!response.ok || !response.body) {
    const json: unknown = await response.json().catch(() => null);
    const parsed = errorSchema.safeParse(json);
    throw new Error(parsed.success ? parsed.data.message : SERVER_DOWN);
  }

  // Читаем через reader, а не for await: асинхронный перебор потока есть не во всех браузерах
  const reader = response.body.pipeThrough(new TextDecoderStream()).getReader();
  let buffer = "";
  let finished = false;

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;

    const { events, rest } = splitSseEvents(buffer + value);
    buffer = rest;

    for (const sseEvent of events) {
      const event = toAskEvent(sseEvent);
      if (!event) continue;

      if (event.type === "done" || event.type === "error") finished = true;
      onEvent(event);
    }
  }

  // Поток кончился без done и error: соединение оборвалось посреди ответа
  if (!finished) throw new Error("Ответ оборвался. Попробуйте ещё раз.");
};
