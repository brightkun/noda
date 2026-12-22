import request from "supertest";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { SESSION_COOKIE } from "../../src/config/auth";
import createApi from "../../src/createApi";
import { pool } from "../../src/plugins/pg";
import { chatStream, EMBEDDING_DIMENSIONS } from "../../src/services/ai.service";
import { waitForEmbeddings } from "../../src/services/embeddings.service";
import { resetDb } from "../db";
import { PASSWORD, registerUser, sessionCookie, uniqueIp } from "../users";

const app = createApi();

const EMAIL = "ann@noda.test";
const NOTE_BODY = "Секретный текст заметки про замыкания";
const ANSWER = "Секретный ответ ученика";

type Entry = Record<string, unknown> & { msg: string; level: string; requestId?: string };

// Всё, что сервер написал в лог с начала теста
let lines: string[] = [];

beforeEach(async () => {
  await resetDb();
  lines = [];
  vi.stubEnv("LOG_LEVEL", "info");
  vi.spyOn(console, "log").mockImplementation((line) => void lines.push(String(line)));
  vi.spyOn(console, "error").mockImplementation((line) => void lines.push(String(line)));
});

const entries = (msg: string, requestId?: string): Entry[] =>
  lines
    .map((line): Entry => JSON.parse(line))
    .filter((entry) => entry.msg === msg && (!requestId || entry.requestId === requestId));

// Запись о запросе появляется на close, это бывает чуть позже, чем клиент получил ответ
const requestEntry = async (res: request.Response): Promise<Entry | undefined> => {
  const id = String(res.headers["x-request-id"]);
  await vi.waitFor(() => expect(entries("Запрос", id)).toHaveLength(1));

  return entries("Запрос", id)[0];
};

const setup = async () => {
  const { agent, user } = await registerUser(app, EMAIL);
  const note = await agent.post("/api/notes").send({ title: "Замыкания", body: NOTE_BODY });
  const noteId = note.body.id as number;
  const { rows } = await pool.query<{ id: number }>(
    `insert into cards (user_id, note_id, question, answer)
     values ($1, $2, 'Вопрос', 'Эталон') returning id`,
    [user.id, noteId],
  );

  return { agent, user, noteId, cardId: rows[0]?.id };
};

const chatReply = (content: string, usage?: object) =>
  Response.json({ choices: [{ message: { content } }], ...(usage && { usage }) });

const GRADE = JSON.stringify({ score: 4, feedback: "Верно" });

describe("лог запросов", () => {
  it("пишет метод, путь без query, статус, время и пользователя под id из ответа", async () => {
    const { agent, user } = await setup();

    const res = await agent.get("/api/notes?tag=react").set("X-Request-Id", "chosen-by-client");

    expect(res.headers["x-request-id"]).toMatch(/^[0-9a-f-]{36}$/);
    expect(await requestEntry(res)).toMatchObject({
      level: "info",
      method: "GET",
      path: "/api/notes",
      status: 200,
      durationMs: expect.any(Number),
      userId: user.id,
    });
  });

  it("по id из ответа 500 находится причина со стеком", async () => {
    const { agent } = await setup();
    vi.spyOn(pool, "query").mockRejectedValueOnce(new Error("база пропала") as never);

    const res = await agent.get("/api/tags");

    expect(res.status).toBe(500);
    expect(res.text).not.toContain("база пропала");
    expect(await requestEntry(res)).toMatchObject({
      level: "error",
      status: 500,
      error: { name: "Error", message: "база пропала", stack: expect.any(Array) },
    });
  });

  it("ошибка PostgreSQL: код есть, значения из запроса нет", async () => {
    const { agent } = await setup();
    const query = pool.query.bind(pool);
    vi.spyOn(pool, "query").mockImplementationOnce(
      () => query("select $1::text::int", [NOTE_BODY]) as never,
    );

    const res = await agent.get("/api/tags");

    expect(await requestEntry(res)).toMatchObject({
      error: { code: "22P02", message: "invalid input syntax for type integer" },
    });
    expect(lines.join("\n")).not.toContain(NOTE_BODY);
  });

  it("у ответов 400 и 401 тоже есть причина", async () => {
    const invalid = await request(app)
      .post("/api/auth/login")
      .set("X-Forwarded-For", uniqueIp())
      .send({ email: "не почта", password: PASSWORD });
    const anonymous = await request(app).get("/api/notes");

    expect(await requestEntry(invalid)).toMatchObject({
      level: "info",
      status: 400,
      error: { message: "Некорректные поля: email" },
    });
    expect(await requestEntry(anonymous)).toMatchObject({
      status: 401,
      error: { message: "Нужно войти" },
    });
  });

  it("healthcheck виден в логе, только когда база недоступна", async () => {
    await request(app).get("/api/health");
    vi.spyOn(pool, "query").mockRejectedValueOnce(new Error("нет соединения") as never);
    const failed = await request(app).get("/api/health");

    expect(await requestEntry(failed)).toMatchObject({
      status: 503,
      error: { message: "нет соединения" },
    });
    expect(entries("Запрос")).toHaveLength(1);
  });
});

describe("личное не попадает в лог", () => {
  it("пароля, куки и почты нет: регистрация, вход, неверный пароль, битый JSON, поддельная кука", async () => {
    const send = (path: string) => request(app).post(path).set("X-Forwarded-For", uniqueIp());
    const registered = await send("/api/auth/register").send({ email: EMAIL, password: PASSWORD });
    const loggedIn = await send("/api/auth/login").send({ email: EMAIL, password: PASSWORD });
    const wrong = await send("/api/auth/login").send({ email: EMAIL, password: `${PASSWORD}-wrong` });
    // JSON.parse цитирует начало тела в тексте ошибки, а в нём пароль
    const broken = await send("/api/auth/login")
      .set("Content-Type", "application/json")
      .send(`{"password":"${PASSWORD}",}`);
    const forged = await request(app).get("/api/notes").set("Cookie", `${SESSION_COOKIE}=forged-token`);
    const tokens = [registered, loggedIn].map(
      (res) => sessionCookie(res)?.split(";")[0]?.replace(`${SESSION_COOKIE}=`, "") ?? "",
    );
    const me = await request(app).get("/api/auth/me").set("Cookie", `${SESSION_COOKIE}=${tokens[0]}`);

    const responses = [registered, loggedIn, wrong, broken, forged, me];
    expect(responses.map((res) => res.status)).toEqual([201, 200, 401, 400, 401, 200]);
    for (const res of responses) expect(await requestEntry(res)).toBeDefined();
    expect(await requestEntry(broken)).toMatchObject({ error: { type: "entity.parse.failed" } });

    const text = lines.join("\n");
    // Без этой проверки пустой токен сделал бы следующие бессмысленными
    expect(tokens.every((token) => token.length > 20)).toBe(true);
    for (const secret of [PASSWORD, "correct-horse", ...tokens, "forged-token", SESSION_COOKIE, EMAIL]) {
      expect(text).not.toContain(secret);
    }
  });

  it("текста заметки и ответа нет, даже если их процитировал шлюз или модель", async () => {
    const { agent, noteId, cardId } = await setup();
    const quote = `${NOTE_BODY} ${ANSWER}`;
    vi.spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(
        Response.json({ error: { message: quote, type: "invalid_request_error", code: 400 } }, { status: 400 }),
      )
      .mockImplementation(async () => chatReply(quote));

    const rejected = await agent.post(`/api/cards/${cardId}/answer`).send({ answer: ANSWER });
    const malformed = await agent.post(`/api/notes/${noteId}/questions`);

    expect([rejected.status, malformed.status]).toEqual([502, 502]);
    await requestEntry(rejected);
    await requestEntry(malformed);
    expect(entries("Ответ модели не прошёл проверку формата")).toHaveLength(2);

    const text = lines.join("\n");
    expect(text).not.toContain("Секретный");
  });
});

describe("лог вызовов ИИ", () => {
  it("успешный вызов: модель, длительность, токены и id того же запроса", async () => {
    const { agent, cardId } = await setup();
    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      chatReply(GRADE, { prompt_tokens: 120, completion_tokens: 30, total_tokens: 150 }),
    );

    const res = await agent.post(`/api/cards/${cardId}/answer`).send({ answer: ANSWER });

    expect(res.status).toBe(200);
    expect(entries("Вызов ИИ", res.headers["x-request-id"])).toEqual([
      expect.objectContaining({
        level: "info",
        operation: "chat",
        model: "test-model",
        outcome: "ok",
        durationMs: expect.any(Number),
        tokens: { prompt: 120, completion: 30, total: 150 },
      }),
    ]);
  });

  it("без usage в ответе шлюза вызов записан, поля tokens нет", async () => {
    const { agent, cardId } = await setup();
    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(chatReply(GRADE));

    await agent.post(`/api/cards/${cardId}/answer`).send({ answer: ANSWER });

    const [call] = entries("Вызов ИИ");
    expect(call).toMatchObject({ outcome: "ok" });
    expect(call).not.toHaveProperty("tokens");
  });

  const timeout = () => new DOMException("The operation was aborted due to timeout", "TimeoutError");
  const failures: [string, () => Response | Error, number, object][] = [
    [
      "шлюз ответил ошибкой",
      () => Response.json({ error: { message: "x", type: "auth_error", code: "bad_key" } }, { status: 401 }),
      502,
      { outcome: "error", gateway: { status: 401, type: "auth_error", code: "bad_key" } },
    ],
    [
      "шлюз недоступен",
      () => new TypeError("fetch failed", { cause: Object.assign(new Error(""), { code: "ECONNREFUSED" }) }),
      502,
      { outcome: "error", cause: { message: "fetch failed", cause: { code: "ECONNREFUSED" } } },
    ],
    ["таймаут до ответа", timeout, 504, { outcome: "timeout" }],
    [
      "таймаут посреди тела ответа",
      () => new Response(new ReadableStream({ start: (controller) => controller.error(timeout()) })),
      504,
      { outcome: "timeout" },
    ],
  ];

  it.each(failures)("%s: причина под id из ответа", async (_name, makeReply, status, expected) => {
    const { agent, cardId } = await setup();
    vi.spyOn(globalThis, "fetch").mockImplementationOnce(async () => {
      const reply = makeReply();
      if (reply instanceof Response) return reply;
      throw reply;
    });

    const res = await agent.post(`/api/cards/${cardId}/answer`).send({ answer: ANSWER });

    expect(res.status).toBe(status);
    expect(await requestEntry(res)).toMatchObject({ level: "error", status });
    expect(entries("Вызов ИИ", res.headers["x-request-id"])).toEqual([
      expect.objectContaining({ level: "error", model: "test-model" }),
    ]);
    expect(entries("Вызов ИИ")[0]).toMatchObject(expected);
  });

  it("уход пользователя со страницы записан как отмена, а не как ошибка", async () => {
    vi.spyOn(globalThis, "fetch").mockImplementation(async (_url, init) => {
      init?.signal?.throwIfAborted();
      return new Response();
    });

    await expect(chatStream([], AbortSignal.abort()).next()).rejects.toThrow();

    expect(entries("Вызов ИИ")).toEqual([
      expect.objectContaining({ level: "info", operation: "chat-stream", outcome: "cancelled" }),
    ]);
  });

  // Первый вызов — эмбеддинг вопроса, второй — ответ потоком
  const mockStream = (...chunks: object[]) => {
    const vector = [1, ...new Array<number>(EMBEDDING_DIMENSIONS - 1).fill(0)];

    return vi.spyOn(globalThis, "fetch").mockImplementation(async (url, init) => {
      if (String(url).endsWith("/embeddings")) {
        const { input }: { input: string[] } = JSON.parse(String(init?.body));
        return Response.json({ data: input.map((_, index) => ({ index, embedding: vector })) });
      }
      return new Response(chunks.map((chunk) => `data: ${JSON.stringify(chunk)}\n\n`).join(""));
    });
  };

  it("«Спросить»: токены потока и фоновый эмбеддинг заметки связаны со своими запросами", async () => {
    vi.stubEnv("OMNIROUTE_EMBEDDING_MODEL", "test-embedding-model");
    const fetchMock = mockStream(
      { choices: [{ delta: { content: "Ответ" } }], usage: null },
      { choices: [], usage: { prompt_tokens: 200, completion_tokens: 5, total_tokens: 205 } },
    );
    const { agent } = await registerUser(app, EMAIL);
    const saved = await agent.post("/api/notes").send({ title: "Замыкания", body: NOTE_BODY });
    await waitForEmbeddings();

    const res = await agent.post("/api/ask").send({ question: "Что такое замыкание?" });

    expect(res.text).toContain("event: done");
    expect(await requestEntry(res)).toMatchObject({ level: "info", status: 200 });
    expect(entries("Вызов ИИ", saved.headers["x-request-id"])).toEqual([
      expect.objectContaining({ operation: "embeddings", model: "test-embedding-model", outcome: "ok" }),
    ]);
    expect(entries("Вызов ИИ", res.headers["x-request-id"])).toEqual([
      expect.objectContaining({ operation: "embeddings", outcome: "ok" }),
      expect.objectContaining({
        operation: "chat-stream",
        outcome: "ok",
        tokens: { prompt: 200, completion: 5, total: 205 },
      }),
    ]);
    // Токены в потоке шлюз отдаёт только по этой просьбе
    expect(JSON.parse(String(fetchMock.mock.calls.at(-1)?.[1]?.body))).toMatchObject({
      stream_options: { include_usage: true },
    });
  });

  it("«Спросить»: сбой посреди потока виден, хотя статус ответа 200", async () => {
    vi.stubEnv("OMNIROUTE_EMBEDDING_MODEL", "test-embedding-model");
    mockStream(
      { choices: [{ delta: { content: "Начало" } }] },
      { error: { message: NOTE_BODY, code: "overloaded" } },
    );
    const { agent } = await registerUser(app, EMAIL);
    await agent.post("/api/notes").send({ title: "Замыкания", body: NOTE_BODY });
    await waitForEmbeddings();

    const res = await agent.post("/api/ask").send({ question: "Что такое замыкание?" });

    expect(await requestEntry(res)).toMatchObject({
      level: "error",
      status: 200,
      error: { message: "ИИ прервал ответ. Попробуйте ещё раз." },
    });
    expect(entries("Вызов ИИ", res.headers["x-request-id"]).at(-1)).toMatchObject({
      operation: "chat-stream",
      outcome: "error",
      gateway: { code: "overloaded" },
    });
    expect(lines.join("\n")).not.toContain(NOTE_BODY);
  });
});
