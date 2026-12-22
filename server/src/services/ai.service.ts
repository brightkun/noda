import { z } from "zod";
import { apiError, isApiError } from "../utils/apiError";
import { describeError, log } from "../utils/logger";

// Шлюз omniroute OpenAI-совместимый: POST {baseUrl}/chat/completions и {baseUrl}/embeddings.
// Вызывается только отсюда, ключ и адрес не уходят в клиент.
const DEFAULT_BASE_URL = "http://localhost:20128/v1";
const CHAT_TIMEOUT_MS = 90_000;
// Эмбеддинг вопроса на странице «Спросить» считается, пока пользователь ждёт: долго висеть нельзя
const EMBEDDING_TIMEOUT_MS = 10_000;
const TEMPERATURE = 0.2;

// Векторы разных моделей между собой не сравнить: после смены модели все эмбеддинги
// надо пересчитать (обнулить notes.embedding и запустить npm run db:embed)
const DEFAULT_EMBEDDING_MODEL = "gemini/gemini-embedding-001";
// Должна совпадать с vector(768) в миграции 004
export const EMBEDDING_DIMENSIONS = 768;

export type ChatMessage = {
  role: "system" | "user" | "assistant";
  content: string;
};

// Ответы шлюза тоже проходят через zod: доверять их форме нельзя
const chatResponseSchema = z.object({
  choices: z
    .array(z.object({ message: z.object({ content: z.string().nullable() }) }))
    .min(1),
});

const embeddingsResponseSchema = z.object({
  data: z.array(
    z.object({
      index: z.number().int(),
      embedding: z.array(z.number()).length(EMBEDDING_DIMENSIONS),
    }),
  ),
});

const gatewayUrl = () => (process.env.OMNIROUTE_BASE_URL || DEFAULT_BASE_URL).replace(/\/+$/, "");

const readConfig = () => {
  const apiKey = process.env.OMNIROUTE_API_KEY;
  const model = process.env.OMNIROUTE_MODEL;

  if (!apiKey || !model) {
    throw apiError.serverError(
      "ИИ не настроен на сервере: задайте OMNIROUTE_API_KEY и OMNIROUTE_MODEL в server/.env",
    );
  }

  return { apiKey, model };
};

const gatewayTimeout = () =>
  apiError.gatewayTimeout("ИИ слишком долго отвечает. Попробуйте ещё раз.");

const isTimeout = (err: unknown) => err instanceof Error && err.name === "TimeoutError";
// AbortError — запрос отменили мы сами (клиент закрыл страницу), это не сбой шлюза
const isAbort = (err: unknown) => err instanceof Error && err.name === "AbortError";

// Токены отдаёт не каждый шлюз и не для каждой модели: нет usage — в логе просто не будет tokens
const usageSchema = z.object({
  usage: z.object({
    prompt_tokens: z.number().optional(),
    completion_tokens: z.number().optional(),
    total_tokens: z.number().optional(),
  }),
});

// Ошибка в формате OpenAI. message не берём: шлюз может процитировать в нём промпт с текстом заметки
const gatewayErrorSchema = z.object({
  error: z.object({
    type: z.string().max(100).nullish().catch(undefined),
    code: z.union([z.string().max(100), z.number()]).nullish().catch(undefined),
  }),
});

const readGatewayError = (json: unknown) => gatewayErrorSchema.safeParse(json).data?.error;

const parseJson = (text: string): unknown => {
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
};

// Один вызов ИИ — одна строка в логе. По ходу вызова в details складываем то, что объяснит сбой
const startAiCall = (operation: "chat" | "chat-stream" | "embeddings", model: string) => {
  const startedAt = performance.now();
  const details: Record<string, unknown> = {};

  const outcomeOf = (err: unknown) => {
    if (err === undefined) return "ok";
    if (isAbort(err)) return "cancelled";
    return isApiError(err) && err.status === 504 ? "timeout" : "error";
  };

  return {
    details,
    readTokens: (json: unknown) => {
      const usage = usageSchema.safeParse(json).data?.usage;
      if (!usage) return;

      details.tokens = {
        prompt: usage.prompt_tokens,
        completion: usage.completion_tokens,
        total: usage.total_tokens,
      };
    },
    // Без ошибки — успех
    finish: (err?: unknown) => {
      const outcome = outcomeOf(err);
      const isFailure = outcome === "timeout" || outcome === "error";

      log[isFailure ? "error" : "info"]("Вызов ИИ", {
        operation,
        model,
        outcome,
        durationMs: Math.round(performance.now() - startedAt),
        ...details,
        ...(isFailure && { error: describeError(err) }),
      });
    },
  };
};

type AiCall = ReturnType<typeof startAiCall>;

// Для вызовов, которые возвращают ответ целиком. Поток завершает свой вызов сам, в chatStream
const logAiCall = async <T>(
  operation: "chat" | "embeddings",
  model: string,
  run: (call: AiCall) => Promise<T>,
): Promise<T> => {
  const call = startAiCall(operation, model);

  try {
    const result = await run(call);
    call.finish();
    return result;
  } catch (err) {
    call.finish(err);
    throw err;
  }
};

// Общая часть всех запросов к шлюзу: POST и перевод сбоев в понятные ошибки API.
// Возвращает ответ целиком: обычный читают через json(), потоковый — по кускам из body
const requestGateway = async (
  call: AiCall,
  path: string,
  apiKey: string,
  body: object,
  signal: AbortSignal,
): Promise<Response> => {
  let response: Response;
  try {
    response = await fetch(`${gatewayUrl()}${path}`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify(body),
      signal,
    });
  } catch (err) {
    if (isAbort(err)) throw err;
    if (isTimeout(err)) throw gatewayTimeout();
    call.details.cause = describeError(err);
    throw apiError.badGateway("Не удалось связаться с ИИ. Проверьте, что omniroute запущен.");
  }

  if (!response.ok) {
    const text = await response.text().catch(() => "");
    call.details.gateway = { status: response.status, ...readGatewayError(parseJson(text)) };

    if (response.status === 401 || response.status === 403) {
      throw apiError.badGateway("ИИ отклонил запрос: проверьте OMNIROUTE_API_KEY.");
    }
    if (response.status === 429) {
      throw apiError.tooManyRequests("Слишком много запросов к ИИ. Подождите и повторите.");
    }
    throw apiError.badGateway(`Сбой на стороне ИИ (код ${response.status}). Попробуйте позже.`);
  }

  return response;
};

// Обычный запрос: тело ответа как unknown, его форму проверяет вызывающий своей схемой
const postGateway = async (
  call: AiCall,
  path: string,
  apiKey: string,
  body: object,
  timeoutMs: number,
): Promise<unknown> => {
  const response = await requestGateway(call, path, apiKey, body, AbortSignal.timeout(timeoutMs));
  const json: unknown = await response.json().catch((err: unknown) => {
    // Заголовки пришли, а тело нет: это таймаут, а не «пустой ответ»
    if (isTimeout(err)) throw gatewayTimeout();
    return null;
  });

  call.readTokens(json);
  return json;
};

const chat = async (messages: ChatMessage[]): Promise<string> => {
  const { apiKey, model } = readConfig();

  return logAiCall("chat", model, async (call) => {
    const json = await postGateway(
      call,
      "/chat/completions",
      apiKey,
      { model, temperature: TEMPERATURE, messages },
      CHAT_TIMEOUT_MS,
    );
    const parsed = chatResponseSchema.safeParse(json);
    const content = parsed.success ? parsed.data.choices[0]?.message.content : null;

    if (!content?.trim()) {
      throw apiError.badGateway("ИИ вернул пустой ответ. Попробуйте ещё раз.");
    }

    return content;
  });
};

// Кусок потокового ответа. choices бывает пустым (keepalive от omniroute),
// а при сбое посреди ответа шлюз присылает error вместо choices
const chatChunkSchema = z.object({
  choices: z
    .array(z.object({ delta: z.object({ content: z.string().nullish() }).optional() }))
    .optional(),
  error: z.unknown().optional(),
});

// Читает поток SSE от шлюза и отдаёт текст ответа по кускам.
// Строки вида «data: {...}», конец — «data: [DONE]»; комментарии и event: пропускаем
async function* readChatStream(call: AiCall, response: Response): AsyncGenerator<string> {
  if (!response.body) {
    throw apiError.badGateway("ИИ вернул пустой ответ. Попробуйте ещё раз.");
  }

  let buffer = "";

  for await (const chunk of response.body.pipeThrough(new TextDecoderStream())) {
    buffer += chunk;
    // Кусок сети может оборваться посреди строки: неполную строку оставляем до следующего
    const lines = buffer.split(/\r?\n/);
    buffer = lines.pop() ?? "";

    for (const line of lines) {
      if (!line.startsWith("data:")) continue;

      const data = line.slice("data:".length).trim();
      if (data === "[DONE]") return;

      const json = parseJson(data);
      const parsed = chatChunkSchema.safeParse(json);
      if (!parsed.success) continue;

      // Токены приходят последним куском, choices в нём пустой
      call.readTokens(json);

      if (parsed.data.error !== undefined) {
        call.details.gateway = readGatewayError(json);
        throw apiError.badGateway("ИИ прервал ответ. Попробуйте ещё раз.");
      }

      const text = parsed.data.choices?.[0]?.delta?.content;
      if (text) yield text;
    }
  }
}

const toStreamError = (call: AiCall, err: unknown): unknown => {
  if (isAbort(err) || isApiError(err)) return err;
  if (isTimeout(err)) return gatewayTimeout();

  call.details.cause = describeError(err);
  return apiError.badGateway("Связь с ИИ оборвалась. Попробуйте ещё раз.");
};

// Ответ модели по кускам, по мере генерации (stream: true).
// Настройки проверяются сразу при вызове, до первого запроса: так ошибка конфигурации
// приходит обычным JSON, пока сервер ещё не начал отвечать потоком.
// signal — отмена, если клиент ушёл; таймаут общий на весь ответ
export const chatStream = (messages: ChatMessage[], signal: AbortSignal): AsyncGenerator<string> => {
  const { apiKey, model } = readConfig();

  return (async function* () {
    const call = startAiCall("chat-stream", model);
    const fullSignal = AbortSignal.any([signal, AbortSignal.timeout(CHAT_TIMEOUT_MS)]);
    // Если читатель бросит поток на середине, до конца try и до catch дело не дойдёт
    let failure: unknown = new DOMException("Поток не дочитан", "AbortError");

    try {
      const response = await requestGateway(
        call,
        "/chat/completions",
        apiKey,
        {
          model,
          temperature: TEMPERATURE,
          messages,
          stream: true,
          // Просьба прислать число токенов последним куском: в потоке его по умолчанию может не быть
          stream_options: { include_usage: true },
        },
        fullSignal,
      );

      yield* readChatStream(call, response);
      failure = undefined;
    } catch (err) {
      failure = toStreamError(call, err);
      throw failure;
    } finally {
      call.finish(failure);
    }
  })();
};

// Модели любят оборачивать JSON в ```json или добавлять текст вокруг
const extractJson = (content: string): unknown => {
  const text = content
    .trim()
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/\s*```$/, "");
  const start = text.indexOf("{");
  const end = text.lastIndexOf("}");

  if (start === -1 || end <= start) return undefined;

  try {
    return JSON.parse(text.slice(start, end + 1));
  } catch {
    return undefined;
  }
};

// Просит у модели JSON и проверяет его схемой. При неверном формате один повтор
// с подсказкой, что именно не так; после второй неудачи ошибка, ничего не сохраняем.
export const askJson = async <S extends z.ZodType>(
  schema: S,
  messages: ChatMessage[],
): Promise<z.output<S>> => {
  let conversation = messages;

  for (let attempt = 1; attempt <= 2; attempt++) {
    const content = await chat(conversation);
    const parsed = schema.safeParse(extractJson(content));

    if (parsed.success) return parsed.data;

    // Сам ответ не пишем: в нём пересказ заметки
    log.error("Ответ модели не прошёл проверку формата", {
      attempt,
      length: content.length,
      issues: parsed.error.issues.map((issue) => `${issue.path.join(".")}: ${issue.message}`),
    });

    conversation = [
      ...messages,
      { role: "assistant", content },
      {
        role: "user",
        content:
          "Ответ не прошёл проверку формата. Верни только JSON без markdown строго в заданном формате.",
      },
    ];
  }

  throw apiError.badGateway("ИИ вернул ответ в неверном формате. Попробуйте ещё раз.");
};

// Модель эмбеддингов из OMNIROUTE_EMBEDDING_MODEL, по умолчанию Gemini.
// null — эмбеддинги выключены (значение off): так в тестах, где шлюза нет
export const embeddingModel = (): string | null => {
  const model = process.env.OMNIROUTE_EMBEDDING_MODEL || DEFAULT_EMBEDDING_MODEL;

  return model === "off" ? null : model;
};

// Эмбеддинги пачки текстов одним запросом. Порядок векторов совпадает с порядком texts
export const embed = async (model: string, texts: string[]): Promise<number[][]> => {
  const apiKey = process.env.OMNIROUTE_API_KEY;

  if (!apiKey) {
    throw apiError.serverError("ИИ не настроен на сервере: задайте OMNIROUTE_API_KEY в server/.env");
  }

  return logAiCall("embeddings", model, async (call) => {
    const json = await postGateway(
      call,
      "/embeddings",
      apiKey,
      { model, input: texts, dimensions: EMBEDDING_DIMENSIONS },
      EMBEDDING_TIMEOUT_MS,
    );
    const parsed = embeddingsResponseSchema.safeParse(json);
    // index — номер текста во входном массиве: порядок элементов в ответе API не обещает
    const items = parsed.success ? parsed.data.data.toSorted((a, b) => a.index - b.index) : [];

    if (items.length !== texts.length || items.some((item, i) => item.index !== i)) {
      throw apiError.badGateway("ИИ вернул эмбеддинги в неверном формате.");
    }

    return items.map((item) => item.embedding);
  });
};
