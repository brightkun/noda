import { z } from "zod";
import { apiError } from "../utils/apiError";

// Шлюз omniroute OpenAI-совместимый: POST {baseUrl}/chat/completions и {baseUrl}/embeddings.
// Вызывается только отсюда, ключ и адрес не уходят в клиент.
const DEFAULT_BASE_URL = "http://localhost:20128/v1";
const CHAT_TIMEOUT_MS = 90_000;
// Эмбеддинг считается при сохранении заметки, пока пользователь ждёт ответа: долго висеть нельзя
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
    console.error("OMNIROUTE_API_KEY или OMNIROUTE_MODEL не заданы в .env");
    throw apiError.serverError(
      "ИИ не настроен на сервере: задайте OMNIROUTE_API_KEY и OMNIROUTE_MODEL в server/.env",
    );
  }

  return { apiKey, model };
};

// Общая часть чата и эмбеддингов: POST в шлюз и перевод сбоев в понятные ошибки API.
// Возвращает тело ответа как unknown: его форму проверяет вызывающий своей схемой
const postGateway = async (
  path: string,
  apiKey: string,
  body: object,
  timeoutMs: number,
): Promise<unknown> => {
  let response: Response;
  try {
    response = await fetch(`${gatewayUrl()}${path}`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(timeoutMs),
    });
  } catch (err) {
    if (err instanceof Error && err.name === "TimeoutError") {
      throw apiError.gatewayTimeout("ИИ слишком долго отвечает. Попробуйте ещё раз.");
    }
    console.error("omniroute недоступен:", err);
    throw apiError.badGateway("Не удалось связаться с ИИ. Проверьте, что omniroute запущен.");
  }

  if (!response.ok) {
    const text = await response.text().catch(() => "");
    console.error(`omniroute вернул ${response.status}:`, text.slice(0, 500));

    if (response.status === 401 || response.status === 403) {
      throw apiError.badGateway("ИИ отклонил запрос: проверьте OMNIROUTE_API_KEY.");
    }
    if (response.status === 429) {
      throw apiError.tooManyRequests("Слишком много запросов к ИИ. Подождите и повторите.");
    }
    throw apiError.badGateway(`Сбой на стороне ИИ (код ${response.status}). Попробуйте позже.`);
  }

  return response.json().catch(() => null);
};

const chat = async (messages: ChatMessage[]): Promise<string> => {
  const { apiKey, model } = readConfig();

  const json = await postGateway(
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

    console.error(`Невалидный ответ модели (попытка ${attempt}):`, content.slice(0, 500));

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

  const json = await postGateway(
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
};
