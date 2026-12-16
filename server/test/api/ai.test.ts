import { beforeEach, describe, expect, it, vi } from "vitest";
import createApi from "../../src/createApi";
import { pool } from "../../src/plugins/pg";
import { resetDb } from "../db";
import { gatewayReply } from "../gateway";
import { registerUser } from "../users";

const app = createApi();

beforeEach(async () => {
  await resetDb();
  // Сбои AI сервер пишет в console.error: в выводе тестов этот шум не нужен
  vi.spyOn(console, "error").mockImplementation(() => {});
});

// Адрес и ключ из test.env в vitest.config.mts
const GATEWAY_URL = "http://omniroute.invalid/v1/chat/completions";

// string — текст ответа модели, Response — ответ шлюза как есть, Error — сеть недоступна
type Reply = string | Response | Error;

// Подменяет fetch: каждый вызов получает следующий ответ по очереди, лишний вызов падает
const mockGateway = (...replies: Reply[]) => {
  const fetchMock = vi
    .spyOn(globalThis, "fetch")
    .mockRejectedValue(new Error("Лишний вызов fetch"));

  for (const reply of replies) {
    if (reply instanceof Error) fetchMock.mockRejectedValueOnce(reply);
    else fetchMock.mockResolvedValueOnce(typeof reply === "string" ? gatewayReply(reply) : reply);
  }

  return fetchMock;
};

type SentBody = {
  model: string;
  temperature: number;
  messages: { role: string; content: string }[];
};

// Что сервер отправил шлюзу в вызове номер call (с нуля)
const sentRequest = (fetchMock: ReturnType<typeof mockGateway>, call: number) => {
  const [url, init] = fetchMock.mock.calls[call] ?? [];
  const body: SentBody = JSON.parse(String(init?.body));

  return { url, headers: new Headers(init?.headers), body };
};

const CARDS = [
  { question: "Что такое замыкание?", answer: "Функция вместе с лексическим окружением" },
  { question: "Когда создаётся замыкание?", answer: "При создании функции" },
  { question: "Зачем нужны замыкания?", answer: "Для приватного состояния и фабрик функций" },
];
const VALID_QUESTIONS = JSON.stringify({ cards: CARDS });

// Заметка и старая непроверенная карточка к ней: новые вопросы её заменяют,
// а при сбое AI она должна остаться как была
const setup = async () => {
  const { agent, user } = await registerUser(app, "ann@noda.test");
  const note = await agent
    .post("/api/notes")
    .send({ title: "Замыкания", body: "Замыкание — функция вместе с лексическим окружением." });
  const noteId = note.body.id as number;

  const { rows } = await pool.query<{ id: number }>(
    `insert into cards (user_id, note_id, question, answer)
     values ($1, $2, 'Старый вопрос', 'Старый ответ')
     returning id`,
    [user.id, noteId],
  );

  return { agent, noteId, cardId: rows[0]?.id };
};

const savedQuestions = async (noteId: number) => {
  const { rows } = await pool.query<{ question: string }>(
    "select question from cards where note_id = $1 order by id",
    [noteId],
  );

  return rows.map((row) => row.question);
};

const QUESTIONS = CARDS.map((card) => card.question);

// Функции, а не готовые ответы: тело Response читается один раз, каждому тесту нужен свой
const failures: [string, () => Reply[]][] = [
  ["два неверных ответа подряд", () => ["Не JSON вообще", JSON.stringify({ cards: [] })]],
  ["шлюз недоступен", () => [new TypeError("fetch failed")]],
  ["шлюз ответил 500", () => [new Response("upstream error", { status: 500 })]],
];

describe("генерация вопросов", () => {
  it("валидный ответ: карточки сохраняются и заменяют непроверенные", async () => {
    const { agent, noteId } = await setup();
    const fetchMock = mockGateway(VALID_QUESTIONS);

    const res = await agent.post(`/api/notes/${noteId}/questions`);

    expect(res.status).toBe(201);
    expect((res.body as { question: string }[]).map((card) => card.question)).toEqual(QUESTIONS);
    expect(await savedQuestions(noteId)).toEqual(QUESTIONS);

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const sent = sentRequest(fetchMock, 0);
    expect(sent.url).toBe(GATEWAY_URL);
    expect(sent.headers.get("Authorization")).toBe("Bearer test-key");
    expect(sent.body).toMatchObject({ model: "test-model", temperature: 0.2 });
    expect(sent.body.messages[1]?.content).toContain("Замыкание — функция");
  });

  it("ответ в обёртке ```json разбирается", async () => {
    const { agent, noteId } = await setup();
    mockGateway("Вот вопросы:\n```json\n" + VALID_QUESTIONS + "\n```");

    const res = await agent.post(`/api/notes/${noteId}/questions`);

    expect(res.status).toBe(201);
    expect(await savedQuestions(noteId)).toEqual(QUESTIONS);
  });

  it("после мусора повторяет запрос с подсказкой и сохраняет второй ответ", async () => {
    const { agent, noteId } = await setup();
    const fetchMock = mockGateway("Конечно! Вот ваши вопросы.", VALID_QUESTIONS);

    const res = await agent.post(`/api/notes/${noteId}/questions`);

    expect(res.status).toBe(201);
    expect(await savedQuestions(noteId)).toEqual(QUESTIONS);
    expect(fetchMock).toHaveBeenCalledTimes(2);

    // Во втором запросе модель видит свой неверный ответ и просьбу исправить формат
    const retry = sentRequest(fetchMock, 1).body.messages;
    expect(retry).toHaveLength(4);
    expect(retry[2]).toEqual({ role: "assistant", content: "Конечно! Вот ваши вопросы." });
    expect(retry[3]?.role).toBe("user");
  });

  it.each(failures)("%s: 502, старые карточки на месте, новых нет", async (_name, makeReplies) => {
    const { agent, noteId } = await setup();
    const replies = makeReplies();
    const fetchMock = mockGateway(...replies);

    const res = await agent.post(`/api/notes/${noteId}/questions`);

    expect(res.status).toBe(502);
    expect(fetchMock).toHaveBeenCalledTimes(replies.length);
    expect(await savedQuestions(noteId)).toEqual(["Старый вопрос"]);
  });
});

describe("проверка ответа на карточку", () => {
  const cardState = async (cardId: number | undefined) => {
    const { rows } = await pool.query<{
      repetitions: number;
      intervalDays: number;
      ease: number;
      dueAt: Date;
    }>(
      `select repetitions, interval_days as "intervalDays", ease, due_at as "dueAt"
       from cards where id = $1`,
      [cardId],
    );

    return rows[0];
  };

  it("оценка от AI сдвигает карточку по SM-2", async () => {
    const { agent, cardId } = await setup();
    const fetchMock = mockGateway(JSON.stringify({ score: 4, feedback: "Верно, но кратко" }));

    const res = await agent.post(`/api/cards/${cardId}/answer`).send({ answer: "Функция и её окружение" });

    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ score: 4, feedback: "Верно, но кратко", correctAnswer: "Старый ответ" });
    expect(sentRequest(fetchMock, 0).body.messages[1]?.content).toContain("Функция и её окружение");
    expect(await cardState(cardId)).toMatchObject({ repetitions: 1, intervalDays: 1, ease: 2.5 });
  });

  it("серия ответов 5, 5, 5 сохраняет SM-2 в базе: 1, 6, 16 дней", async () => {
    const { agent, cardId } = await setup();
    const intervals: number[] = [];

    for (let i = 0; i < 3; i += 1) {
      mockGateway(JSON.stringify({ score: 5, feedback: "Отлично" }));
      const res = await agent.post(`/api/cards/${cardId}/answer`).send({ answer: "Ответ" });
      expect(res.status).toBe(200);

      const state = await cardState(cardId);
      intervals.push(state?.intervalDays ?? -1);
      // due_at сдвинут ровно на интервал от момента ответа
      const days = ((state?.dueAt.getTime() ?? 0) - Date.now()) / 86_400_000;
      expect(days).toBeCloseTo(state?.intervalDays ?? -1, 1);
    }

    expect(intervals).toEqual([1, 6, 16]);
    expect((await cardState(cardId))?.repetitions).toBe(3);
  });

  it.each(failures)("%s: 502, карточка не меняется", async (_name, makeReplies) => {
    const { agent, cardId } = await setup();
    const before = await cardState(cardId);
    mockGateway(...makeReplies());

    const res = await agent.post(`/api/cards/${cardId}/answer`).send({ answer: "Не знаю" });

    expect(res.status).toBe(502);
    expect(await cardState(cardId)).toEqual(before);
  });
});
