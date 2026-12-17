import request from "supertest";
import { beforeAll, describe, expect, it, vi } from "vitest";
import createApi from "../../src/createApi";
import { pool } from "../../src/plugins/pg";
import { resetDb } from "../db";
import { gatewayReply } from "../gateway";
import { PASSWORD, registerUser } from "../users";

// Счётчики лимитов в памяти процесса, у файла свои: Vitest грузит модули заново для каждого файла.
// База чистится один раз на файл: truncate … restart identity выдал бы следующему тесту те же
// id пользователей, и он унаследовал бы их счётчики. Поэтому у каждого теста свои email
const app = createApi();

beforeAll(resetDb);

const QUESTIONS = JSON.stringify({
  cards: [
    { question: "Что такое замыкание?", answer: "Функция вместе с окружением" },
    { question: "Когда создаётся замыкание?", answer: "При создании функции" },
    { question: "Зачем нужны замыкания?", answer: "Для приватного состояния" },
  ],
});

const GRADE = JSON.stringify({ score: 5, feedback: "Верно" });

// Шлюз отвечает одним и тем же текстом сколько угодно раз
const mockGateway = (content: string) =>
  vi.spyOn(globalThis, "fetch").mockImplementation(async () => gatewayReply(content));

// Пользователь с заметкой и карточкой к ней. Оба пользователя ходят с 127.0.0.1:
// если бы лимит AI считался по IP, второй упёрся бы в лимит первого
const setup = async (email: string) => {
  const { agent, user } = await registerUser(app, email);
  const note = await agent.post("/api/notes").send({ title: "Замыкания", body: "Функция и окружение." });
  const { rows } = await pool.query<{ id: number }>(
    `insert into cards (user_id, note_id, question, answer)
     values ($1, $2, 'Вопрос', 'Ответ') returning id`,
    [user.id, note.body.id],
  );

  const generate = () => agent.post(`/api/notes/${note.body.id}/questions`);
  const answer = (cardId = rows[0]?.id) => agent.post(`/api/cards/${cardId}/answer`).send({ answer: "Ответ" });

  return { userId: user.id, generate, answer };
};

describe("лимиты AI на пользователя", () => {
  it("11-я генерация за час даёт 429, а у другого пользователя всё работает", async () => {
    const ann = await setup("gen-ann@noda.test");
    const bob = await setup("gen-bob@noda.test");
    const fetchMock = mockGateway(QUESTIONS);

    for (let i = 0; i < 10; i++) {
      expect((await ann.generate()).status).toBe(201);
    }

    const blocked = await ann.generate();

    expect(blocked.status).toBe(429);
    expect(blocked.body.message).toMatch(/не больше 10 раз в час/);
    // Отказ до вызова AI: квота провайдера не тратится
    expect(fetchMock).toHaveBeenCalledTimes(10);

    expect((await bob.generate()).status).toBe(201);

    // Лимит генераций не задевает проверку ответов. Карточка из setup уже заменена
    // сгенерированными (непроверенные карточки генерация пересоздаёт), берём новую
    const { rows } = await pool.query<{ id: number }>("select id from cards where user_id = $1 limit 1", [
      ann.userId,
    ]);
    mockGateway(GRADE);
    expect((await ann.answer(rows[0]?.id)).status).toBe(200);
  });

  it("61-я проверка ответа за час даёт 429, а у другого пользователя всё работает", async () => {
    const ann = await setup("answer-ann@noda.test");
    const bob = await setup("answer-bob@noda.test");
    const fetchMock = mockGateway(GRADE);

    for (let i = 0; i < 60; i++) {
      expect((await ann.answer()).status).toBe(200);
    }

    const blocked = await ann.answer();

    expect(blocked.status).toBe(429);
    expect(blocked.body.message).toMatch(/не больше 60 ответов в час/);
    expect(fetchMock).toHaveBeenCalledTimes(60);

    expect((await bob.answer()).status).toBe(200);
  });
});

describe("лимит вопросов к заметкам", () => {
  it("31-й вопрос за час даёт 429, а у другого пользователя всё работает", async () => {
    const { agent: ann } = await registerUser(app, "ask-ann@noda.test");
    const { agent: bob } = await registerUser(app, "ask-bob@noda.test");
    vi.stubEnv("OMNIROUTE_EMBEDDING_MODEL", "test-embedding-model");
    // Шлюз считает эмбеддинг вопроса; заметок нет, поэтому до модели дело не доходит
    const fetchMock = vi
      .spyOn(globalThis, "fetch")
      .mockImplementation(async () =>
        Response.json({ data: [{ index: 0, embedding: new Array<number>(768).fill(0.1) }] }),
      );
    const ask = (agent: typeof ann) => agent.post("/api/ask").send({ question: "Что такое замыкание?" });

    for (let i = 0; i < 30; i++) {
      expect((await ask(ann)).status).toBe(200);
    }

    const blocked = await ask(ann);

    expect(blocked.status).toBe(429);
    expect(blocked.body.message).toMatch(/не больше 30 вопросов в час/);
    expect(fetchMock).toHaveBeenCalledTimes(30);

    expect((await ask(bob)).status).toBe(200);
  });
});

describe("лимит регистраций", () => {
  const register = (ip: string, email: string) =>
    request(app).post("/api/auth/register").set("X-Forwarded-For", ip).send({ email, password: PASSWORD });

  it("6-я регистрация за час с одного IP даёт 429, с другого IP работает", async () => {
    const ip = "203.0.113.50";

    for (let i = 1; i <= 5; i++) {
      expect((await register(ip, `user${i}@noda.test`)).status).toBe(201);
    }

    const blocked = await register(ip, "user6@noda.test");

    expect(blocked.status).toBe(429);
    expect(blocked.body.message).toMatch(/Слишком много регистраций/);

    const { rows } = await pool.query("select 1 from users where email = 'user6@noda.test'");
    expect(rows).toEqual([]);

    expect((await register("203.0.113.51", "user6@noda.test")).status).toBe(201);
  });

  it("неудачные попытки тоже считаются: занятый email тратит лимит", async () => {
    const ip = "203.0.113.52";

    expect((await register(ip, "taken@noda.test")).status).toBe(201);
    for (let i = 0; i < 4; i++) {
      expect((await register(ip, "taken@noda.test")).status).toBe(409);
    }

    expect((await register(ip, "free@noda.test")).status).toBe(429);
  });
});
