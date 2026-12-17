import request from "supertest";
import { beforeEach, describe, expect, it, vi } from "vitest";
import createApi from "../../src/createApi";
import { pool } from "../../src/plugins/pg";
import { EMBEDDING_DIMENSIONS } from "../../src/services/ai.service";
import { readSeedNotes } from "../../src/utils/readSeedNotes";
import { resetDb } from "../db";
import { registerUser } from "../users";

const app = createApi();

// Адрес из test.env в vitest.config.mts
const EMBEDDINGS_URL = "http://omniroute.invalid/v1/embeddings";
const MODEL = "test-embedding-model";

beforeEach(async () => {
  await resetDb();
  // В остальных тестах эмбеддинги выключены (off), здесь включаем
  vi.stubEnv("OMNIROUTE_EMBEDDING_MODEL", MODEL);
  // Сбои AI сервер пишет в console.error: в выводе тестов этот шум не нужен
  vi.spyOn(console, "error").mockImplementation(() => {});
});

// Вектор под углом degrees в плоскости первых двух осей. Близость двух таких векторов
// равна косинусу разницы углов: так в тесте легко задать, какие заметки «похожи»
const vectorAt = (degrees: number): number[] => {
  const vector = new Array<number>(EMBEDDING_DIMENSIONS).fill(0);
  const radians = (degrees * Math.PI) / 180;

  vector[0] = Math.cos(radians);
  vector[1] = Math.sin(radians);
  return vector;
};

type EmbeddingsBody = { model: string; input: string[]; dimensions: number };

// Подменяет шлюз: вектор заметки выбирается по названию (первая строка текста),
// незнакомым названиям угол 0. Элементы ответа идут в обратном порядке:
// сервер обязан расставить векторы по index, а не по месту в массиве
const mockEmbeddings = (angles: Record<string, number> = {}) =>
  vi.spyOn(globalThis, "fetch").mockImplementation(async (_url, init) => {
    const body: EmbeddingsBody = JSON.parse(String(init?.body));
    const data = body.input.map((text, index) => {
      const title = text.split("\n")[0] ?? "";
      return { index, embedding: vectorAt(angles[title] ?? 0) };
    });

    return Response.json({ data: data.reverse() });
  });

// Что сервер отправил шлюзу в вызове номер call (с нуля)
const sentRequest = (fetchMock: ReturnType<typeof mockEmbeddings>, call: number) => {
  const [url, init] = fetchMock.mock.calls[call] ?? [];
  const body: EmbeddingsBody = JSON.parse(String(init?.body));

  return { url, body };
};

const hasEmbedding = async (noteId: number) => {
  const { rows } = await pool.query<{ has: boolean }>(
    "select embedding is not null as has from notes where id = $1",
    [noteId],
  );

  return rows[0]?.has;
};

describe("эмбеддинги заметок", () => {
  it("при создании заметки отправляет шлюзу название и текст и сохраняет вектор", async () => {
    const fetchMock = mockEmbeddings();
    const { agent } = await registerUser(app, "ann@noda.test");

    const res = await agent.post("/api/notes").send({ title: "Замыкания", body: "Функция и окружение" });

    expect(res.status).toBe(201);
    expect(fetchMock).toHaveBeenCalledTimes(1);

    const { url, body } = sentRequest(fetchMock, 0);
    expect(url).toBe(EMBEDDINGS_URL);
    expect(body).toEqual({
      model: MODEL,
      input: ["Замыкания\n\nФункция и окружение"],
      dimensions: EMBEDDING_DIMENSIONS,
    });
    expect(await hasEmbedding(res.body.id)).toBe(true);
  });

  it("сохранение без изменений не вызывает шлюз, новый текст пересчитывается", async () => {
    const fetchMock = mockEmbeddings();
    const { agent } = await registerUser(app, "ann@noda.test");
    const note = await agent.post("/api/notes").send({ title: "Замыкания", body: "Старый текст" });

    await agent.put(`/api/notes/${note.body.id}`).send({ title: "Замыкания", body: "Старый текст" });
    expect(fetchMock).toHaveBeenCalledTimes(1);

    await agent.put(`/api/notes/${note.body.id}`).send({ title: "Замыкания", body: "Новый текст" });
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(sentRequest(fetchMock, 1).body.input).toEqual(["Замыкания\n\nНовый текст"]);
    expect(await hasEmbedding(note.body.id)).toBe(true);
  });

  it("сбой шлюза не мешает сохранить заметку, вектор досчитывается при следующем сохранении", async () => {
    const fetchMock = mockEmbeddings();
    fetchMock.mockRejectedValueOnce(new Error("Сеть недоступна"));
    const { agent } = await registerUser(app, "ann@noda.test");

    const first = await agent.post("/api/notes").send({ title: "Замыкания", body: "" });

    expect(first.status).toBe(201);
    expect(await hasEmbedding(first.body.id)).toBe(false);

    // Следующее сохранение одним запросом считает и свою заметку, и пропущенную
    const second = await agent.post("/api/notes").send({ title: "Промисы", body: "" });

    expect(sentRequest(fetchMock, 1).body.input).toEqual(["Замыкания\n\n", "Промисы\n\n"]);
    expect(await hasEmbedding(first.body.id)).toBe(true);
    expect(await hasEmbedding(second.body.id)).toBe(true);
  });

  it("вектор не той размерности не сохраняется", async () => {
    const fetchMock = mockEmbeddings();
    fetchMock.mockResolvedValueOnce(Response.json({ data: [{ index: 0, embedding: [0.1, 0.2] }] }));
    const { agent } = await registerUser(app, "ann@noda.test");

    const res = await agent.post("/api/notes").send({ title: "Замыкания", body: "" });

    expect(res.status).toBe(201);
    expect(await hasEmbedding(res.body.id)).toBe(false);
  });

  it("с OMNIROUTE_EMBEDDING_MODEL=off шлюз не вызывается, похожих нет", async () => {
    vi.stubEnv("OMNIROUTE_EMBEDDING_MODEL", "off");
    const fetchMock = mockEmbeddings();
    const { agent } = await registerUser(app, "ann@noda.test");
    const first = await agent.post("/api/notes").send({ title: "Замыкания", body: "" });
    await agent.post("/api/notes").send({ title: "Область видимости", body: "" });

    const res = await agent.get(`/api/notes/${first.body.id}/similar`);

    expect(res.status).toBe(200);
    expect(res.body).toEqual([]);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("песочница считает векторы всех заметок-примеров одним запросом", async () => {
    const fetchMock = mockEmbeddings();
    const agent = request.agent(app);

    const res = await agent.post("/api/auth/demo").set("X-Forwarded-For", "203.0.113.60");

    expect(res.status).toBe(201);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(sentRequest(fetchMock, 0).body.input).toHaveLength(readSeedNotes().length);

    const { rows } = await pool.query<{ count: number }>(
      "select count(*)::int as count from notes where user_id = $1 and embedding is null",
      [res.body.id],
    );
    expect(rows[0]?.count).toBe(0);
  });
});

describe("GET /api/notes/:id/similar", () => {
  // Углы относительно «Замыканий»: 20° — близость 0.94, 40° — 0.77, 70° — 0.34 (ниже порога)
  const ANGLES = {
    Замыкания: 0,
    "Область видимости": 20,
    Промисы: 40,
    Борщ: 70,
    Модули: 10,
    Каррирование: 5,
    "Чужие замыкания": 1,
  };

  it("возвращает близкие по смыслу заметки без уже связанных, от самой близкой", async () => {
    mockEmbeddings(ANGLES);
    const ann = await registerUser(app, "ann@noda.test");
    const bob = await registerUser(app, "bob@noda.test");

    // Модули и Каррирование очень близки, но уже связаны с Замыканиями: исходящая и входящая ссылки
    const closures = await ann.agent.post("/api/notes").send({ title: "Замыкания", body: "См. [[Модули]]" });
    await ann.agent.post("/api/notes").send({ title: "Модули", body: "" });
    await ann.agent.post("/api/notes").send({ title: "Каррирование", body: "Опирается на [[Замыкания]]" });
    await ann.agent.post("/api/notes").send({ title: "Промисы", body: "" });
    await ann.agent.post("/api/notes").send({ title: "Область видимости", body: "" });
    await ann.agent.post("/api/notes").send({ title: "Борщ", body: "" });
    // Почти совпадает по смыслу, но это заметка другого пользователя
    await bob.agent.post("/api/notes").send({ title: "Чужие замыкания", body: "" });

    const res = await ann.agent.get(`/api/notes/${closures.body.id}/similar`);

    expect(res.status).toBe(200);
    expect(res.body.map((note: { title: string }) => note.title)).toEqual([
      "Область видимости",
      "Промисы",
    ]);
    expect(res.body[0].score).toBeCloseTo(Math.cos((20 * Math.PI) / 180), 5);
  });

  it("на чужую и несуществующую заметку отвечает 404", async () => {
    mockEmbeddings();
    const ann = await registerUser(app, "ann@noda.test");
    const bob = await registerUser(app, "bob@noda.test");
    const note = await ann.agent.post("/api/notes").send({ title: "Замыкания", body: "" });

    expect((await bob.agent.get(`/api/notes/${note.body.id}/similar`)).status).toBe(404);
    expect((await ann.agent.get("/api/notes/9999/similar")).status).toBe(404);
  });
});
