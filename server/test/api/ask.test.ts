import request from "supertest";
import { beforeEach, describe, expect, it, vi } from "vitest";
import createApi from "../../src/createApi";
import { EMBEDDING_DIMENSIONS } from "../../src/services/ai.service";
import { NOT_FOUND_ANSWER } from "../../src/services/ask.service";
import { waitForEmbeddings } from "../../src/services/embeddings.service";
import { resetDb } from "../db";
import { registerUser } from "../users";

const app = createApi();

// Адреса из test.env в vitest.config.mts
const EMBEDDINGS_URL = "http://omniroute.invalid/v1/embeddings";
const CHAT_URL = "http://omniroute.invalid/v1/chat/completions";
const QUESTION = "Что такое замыкание?";

beforeEach(async () => {
  await resetDb();
  // В остальных тестах эмбеддинги выключены (off), здесь включаем
  vi.stubEnv("OMNIROUTE_EMBEDDING_MODEL", "test-embedding-model");
  // Сбои AI сервер пишет в console.error: в выводе тестов этот шум не нужен
  vi.spyOn(console, "error").mockImplementation(() => {});
});

// Вектор под углом degrees в плоскости первых двух осей: близость двух таких
// векторов равна косинусу разницы углов (60° → 0.5, ниже порога 0.6)
const vectorAt = (degrees: number): number[] => {
  const vector = new Array<number>(EMBEDDING_DIMENSIONS).fill(0);
  const radians = (degrees * Math.PI) / 180;

  vector[0] = Math.cos(radians);
  vector[1] = Math.sin(radians);
  return vector;
};

// Потоковый ответ шлюза. Байты режутся на куски по 7: строки SSE и даже буквы
// кириллицы (2 байта) приходят разорванными, сервер обязан их склеить
const gatewayStream = (lines: string[]) => {
  const bytes = new TextEncoder().encode(lines.map((line) => `${line}\n\n`).join(""));

  return new Response(
    new ReadableStream({
      start(controller) {
        for (let i = 0; i < bytes.length; i += 7) controller.enqueue(bytes.slice(i, i + 7));
        controller.close();
      },
    }),
    { headers: { "Content-Type": "text/event-stream" } },
  );
};

const delta = (content: string) => `data: ${JSON.stringify({ choices: [{ delta: { content } }] })}`;

type Gateway = {
  // угол вектора по первой строке текста (название заметки или вопрос), остальным 0
  angles?: Record<string, number>;
  chat?: () => Response | Promise<Response>;
};

// Подменяет шлюз: эмбеддинги считаются по углам, чат отвечает потоком
const mockGateway = ({ angles = {}, chat }: Gateway) =>
  vi.spyOn(globalThis, "fetch").mockImplementation(async (url, init) => {
    if (url === EMBEDDINGS_URL) {
      const body: { input: string[] } = JSON.parse(String(init?.body));
      const data = body.input.map((text, index) => ({
        index,
        embedding: vectorAt(angles[text.split("\n")[0] ?? ""] ?? 0),
      }));
      return Response.json({ data });
    }
    if (url === CHAT_URL && chat) return chat();

    throw new Error(`Неожиданный запрос ${String(url)}`);
  });

// События SSE из текста ответа: «event: имя», «data: JSON», между событиями пустая строка
const readEvents = (text: string) =>
  text
    .split("\n\n")
    .filter(Boolean)
    .map((block) => {
      const [eventLine = "", dataLine = ""] = block.split("\n");
      return {
        event: eventLine.replace("event: ", ""),
        data: JSON.parse(dataLine.replace("data: ", "")) as unknown,
      };
    });

// Пользователь с заметками: Замыкания и Область видимости близки к вопросу, Борщ далеко
const setup = async () => {
  const { agent } = await registerUser(app, "ann@noda.test");
  const { agent: bob } = await registerUser(app, "bob@noda.test");

  await agent.post("/api/notes").send({ title: "Замыкания", body: "Функция и её окружение." });
  await agent.post("/api/notes").send({ title: "Область видимости", body: "Где видна переменная." });
  await agent.post("/api/notes").send({ title: "Борщ", body: "Свёкла и капуста." });
  // Чужая заметка ближе всех к вопросу, но в источники попасть не должна
  await bob.post("/api/notes").send({ title: "Чужие замыкания", body: "Секрет Боба." });
  // Эмбеддинги считаются в фоне: без них вопрос не найдёт ни одной заметки
  await waitForEmbeddings();

  return agent;
};

const ANGLES = { [QUESTION]: 0, Замыкания: 10, "Область видимости": 40, Борщ: 90, "Чужие замыкания": 0 };

describe("POST /api/ask", () => {
  it("отвечает потоком по своим заметкам: sources, куски текста, done", async () => {
    const fetchMock = mockGateway({
      angles: ANGLES,
      chat: () =>
        gatewayStream([
          // keepalive от omniroute: пустой choices, его надо пропустить
          `data: ${JSON.stringify({ choices: [] })}`,
          ": комментарий SSE",
          delta("Замыкание — функция "),
          delta("вместе с окружением, см. [[Замыкания]]."),
          `data: ${JSON.stringify({ choices: [{ delta: {}, finish_reason: "stop" }] })}`,
          "data: [DONE]",
        ]),
    });
    const agent = await setup();

    const res = await agent.post("/api/ask").send({ question: `  ${QUESTION}  ` });

    expect(res.status).toBe(200);
    expect(res.headers["content-type"]).toMatch(/^text\/event-stream/);

    const events = readEvents(res.text);
    expect(events.map((e) => e.event)).toEqual(["sources", "delta", "delta", "done"]);
    // Ближайшая первой, Борщ ниже порога, чужой заметки нет
    expect(events[0]?.data).toEqual({
      sources: [
        { id: expect.any(Number), title: "Замыкания" },
        { id: expect.any(Number), title: "Область видимости" },
      ],
    });
    expect(events.slice(1, 3).map((e) => e.data)).toEqual([
      { text: "Замыкание — функция " },
      { text: "вместе с окружением, см. [[Замыкания]]." },
    ]);

    // Вопрос эмбеддится без пробелов по краям, модели уходят только найденные заметки
    const embedded = fetchMock.mock.calls
      .filter(([url]) => url === EMBEDDINGS_URL)
      .map(([, init]): { input: string[] } => JSON.parse(String(init?.body)));
    expect(embedded.at(-1)?.input).toEqual([QUESTION]);

    const [, chatInit] = fetchMock.mock.calls.find(([url]) => url === CHAT_URL) ?? [];
    const sent: { stream: boolean; temperature: number; messages: { role: string; content: string }[] } =
      JSON.parse(String(chatInit?.body));

    expect(sent.stream).toBe(true);
    expect(sent.temperature).toBe(0.2);
    expect(sent.messages[0]?.role).toBe("system");
    expect(JSON.parse(sent.messages[1]?.content ?? "")).toEqual({
      question: QUESTION,
      notes: [
        { title: "Замыкания", text: "Функция и её окружение." },
        { title: "Область видимости", text: "Где видна переменная." },
      ],
    });
  });

  it("если подходящих заметок нет, отвечает готовым текстом без вызова модели", async () => {
    const fetchMock = mockGateway({ angles: { ...ANGLES, [QUESTION]: 180 } });
    const agent = await setup();

    const res = await agent.post("/api/ask").send({ question: QUESTION });
    const events = readEvents(res.text);

    expect(events).toEqual([
      { event: "sources", data: { sources: [] } },
      { event: "delta", data: { text: NOT_FOUND_ANSWER } },
      { event: "done", data: {} },
    ]);
    expect(fetchMock.mock.calls.some(([url]) => url === CHAT_URL)).toBe(false);
  });

  it("сбой шлюза посреди ответа приходит событием error, done нет", async () => {
    mockGateway({
      angles: ANGLES,
      chat: () => gatewayStream([delta("Начало"), `data: ${JSON.stringify({ error: { message: "upstream" } })}`]),
    });
    const agent = await setup();

    const events = readEvents((await agent.post("/api/ask").send({ question: QUESTION })).text);

    expect(events.map((e) => e.event)).toEqual(["sources", "delta", "error"]);
    expect(events[2]?.data).toEqual({ message: "ИИ прервал ответ. Попробуйте ещё раз." });
  });

  it("ошибка шлюза в начале ответа тоже приходит событием error", async () => {
    mockGateway({ angles: ANGLES, chat: () => new Response("rate limited", { status: 429 }) });
    const agent = await setup();

    const events = readEvents((await agent.post("/api/ask").send({ question: QUESTION })).text);

    expect(events.map((e) => e.event)).toEqual(["sources", "error"]);
    expect(events[1]?.data).toEqual({ message: "Слишком много запросов к ИИ. Подождите и повторите." });
  });

  it("если шлюз недоступен при поиске, отвечает 502 обычным JSON", async () => {
    vi.spyOn(globalThis, "fetch").mockRejectedValue(new TypeError("fetch failed"));
    const agent = await setup();

    const res = await agent.post("/api/ask").send({ question: QUESTION });

    expect(res.status).toBe(502);
    expect(res.body.message).toMatch(/Не удалось связаться с ИИ/);
  });

  it("при выключенных эмбеддингах отвечает 500 с понятным текстом", async () => {
    vi.stubEnv("OMNIROUTE_EMBEDDING_MODEL", "off");
    const fetchMock = vi.spyOn(globalThis, "fetch");
    const agent = await setup();

    const res = await agent.post("/api/ask").send({ question: QUESTION });

    expect(res.status).toBe(500);
    expect(res.body.message).toMatch(/Поиск по заметкам выключен/);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("пустой и слишком длинный вопрос дают 400, без входа 401", async () => {
    const { agent } = await registerUser(app, "ann@noda.test");
    const fetchMock = vi.spyOn(globalThis, "fetch");

    expect((await agent.post("/api/ask").send({ question: "   " })).status).toBe(400);
    expect((await agent.post("/api/ask").send({ question: "а".repeat(501) })).status).toBe(400);
    expect(fetchMock).not.toHaveBeenCalled();

    expect((await request(app).post("/api/ask").send({ question: QUESTION })).status).toBe(401);
  });
});
