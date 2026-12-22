import { Request, Response } from "express";
import { askBodySchema } from "../schemas/ask.schema";
import { getUserId } from "../utils/getUserId";
import { isApiError } from "../utils/apiError";
import * as askService from "../services/ask.service";

// Одно событие SSE: «event: имя» и «data: JSON», пустая строка — конец события
const sendEvent = (res: Response, event: string, data: object) => {
  res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
};

// Ответ потоком (Server-Sent Events): sources — заметки, по которым ищем ответ,
// delta — следующий кусок текста, done — конец, error — сбой посреди ответа.
// Всё, что может упасть до начала потока, падает обычной ошибкой с JSON и кодом
export const ask = async (req: Request, res: Response) => {
  // Клиент закрыл страницу: отменяем запрос к ИИ, чтобы не тратить квоту впустую.
  // Подписываемся до поиска заметок: если уйти, пока идёт поиск, close придёт именно тогда.
  // close приходит и после обычного завершения, тогда abort ничего не меняет
  const controller = new AbortController();
  res.on("close", () => controller.abort());

  const { question } = askBodySchema.parse(req.body);
  const sources = await askService.findSources(getUserId(req), question);

  const answer = askService.streamAnswer(question, sources, controller.signal);

  res.writeHead(200, {
    "Content-Type": "text/event-stream; charset=utf-8",
    // no-transform: прокси не должны сжимать и копить ответ, иначе текст придёт целиком в конце
    "Cache-Control": "no-cache, no-transform",
    // nginx по умолчанию буферизует ответ upstream; этот заголовок отключает буфер
    "X-Accel-Buffering": "no",
  });

  sendEvent(res, "sources", {
    sources: sources.map(({ id, title }) => ({ id, title })),
  });

  try {
    for await (const text of answer) {
      sendEvent(res, "delta", { text });
    }
    sendEvent(res, "done", {});
  } catch (err) {
    // Клиент ушёл сам: писать уже некому
    if (controller.signal.aborted) return;

    // Статус 200 уже ушёл: без этого запрос выглядел бы в логе успешным
    res.locals.error = err;
    sendEvent(res, "error", {
      message: isApiError(err) ? err.message : "Внутренняя ошибка сервера",
    });
  }

  res.end();
};
