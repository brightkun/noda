import jwt from "jsonwebtoken";
import request from "supertest";
import { beforeEach, describe, expect, it } from "vitest";
import createApi from "../../src/createApi";
import { JWT_SECRET } from "../../src/config/auth";
import { SANDBOX_TTL_SECONDS } from "../../src/config/demo";
import { pool } from "../../src/plugins/pg";
import { deleteExpiredSandboxes } from "../../src/services/sandbox.service";
import { readSeedCards } from "../../src/utils/readSeedCards";
import { readSeedNotes } from "../../src/utils/readSeedNotes";
import { resetDb } from "../db";
import { registerUser, sessionCookie, TestUser } from "../users";

// Лимит песочниц живёт в памяти процесса и общий на весь файл: у каждого теста
// свои адреса из TEST-NET-3, чтобы тесты не съедали лимит друг у друга
const app = createApi();

beforeEach(resetDb);

type SandboxUser = TestUser & { expiresAt: string };
type NoteRef = { id: number; title: string };

const SEED_COUNT = readSeedNotes().length;

// agent хранит куку сессии, как браузер после клика по кнопке
const openSandbox = async (ip: string) => {
  const agent = request.agent(app);
  const res = await agent.post("/api/auth/demo").set("X-Forwarded-For", ip);

  if (res.status !== 201) {
    throw new Error(`Песочница вернула ${res.status}: ${res.text}`);
  }

  const user: SandboxUser = res.body;

  return { agent, user, res };
};

const countRows = async (table: string, userId: number) => {
  const { rows } = await pool.query<{ count: number }>(
    `select count(*)::int as count from ${table} where user_id = $1`,
    [userId],
  );

  return rows[0]?.count;
};

describe("демо-песочница", () => {
  it("открывает главную с заметками-примерами и графом", async () => {
    const before = Date.now();
    const { agent, user, res } = await openSandbox("203.0.113.30");

    expect(user.email).toMatch(/^demo-[0-9a-f-]{36}@noda\.invalid$/);

    // Срок жизни — сутки от создания
    const ttlMs = new Date(user.expiresAt).getTime() - before;
    expect(ttlMs).toBeGreaterThan(SANDBOX_TTL_SECONDS * 1000 - 60_000);
    expect(ttlMs).toBeLessThanOrEqual(SANDBOX_TTL_SECONDS * 1000 + 60_000);

    // Кука и токен кончаются вместе с песочницей, а не через обычные 7 дней
    const cookie = sessionCookie(res) ?? "";
    const maxAge = Number(/Max-Age=(\d+)/.exec(cookie)?.[1]);
    expect(maxAge).toBeGreaterThan(SANDBOX_TTL_SECONDS - 60);
    expect(maxAge).toBeLessThanOrEqual(SANDBOX_TTL_SECONDS);

    const token = /noda_session=([^;]+)/.exec(cookie)?.[1] ?? "";
    const payload = jwt.verify(token, JWT_SECRET);
    const exp = typeof payload === "string" ? undefined : payload.exp;
    expect(Math.abs((exp ?? 0) * 1000 - new Date(user.expiresAt).getTime())).toBeLessThan(5_000);

    expect((await agent.get("/api/auth/me")).body).toEqual(user);

    const notes = await agent.get("/api/notes");
    expect(notes.status).toBe(200);
    expect(notes.body).toHaveLength(SEED_COUNT);
    expect(SEED_COUNT).toBe(17);

    const graph = await agent.get("/api/graph");
    expect(graph.body.nodes).toHaveLength(SEED_COUNT);
    expect(graph.body.links.length).toBeGreaterThan(0);

    expect((await agent.get("/api/tags")).body.length).toBeGreaterThan(0);
  });

  it("сразу есть карточки к повторению, в том же порядке, что в cards.json", async () => {
    const cards = readSeedCards();
    const { agent } = await openSandbox("203.0.113.37");

    const today = await agent.get("/api/review/today");

    expect(today.status).toBe(200);
    expect(cards.length).toBeGreaterThanOrEqual(5);
    expect(
      today.body.map((card: { noteTitle: string; question: string }) => [card.noteTitle, card.question]),
    ).toEqual(cards.map((card) => [card.note, card.question]));
    // Эталонный ответ до проверки не отдаём и у готовых карточек
    expect(today.body[0]).not.toHaveProperty("answer");
  });

  it("связи и теги совпадают с теми, что даёт обычное сохранение заметок", async () => {
    const { agent } = await openSandbox("203.0.113.31");

    // Тот же набор заметок, сохранённый по одной через API, как это делает сид
    const ann = await registerUser(app, "ann@noda.test");
    for (const note of readSeedNotes()) {
      expect((await ann.agent.post("/api/notes").send(note)).status).toBe(201);
    }

    // id у двух пользователей разные, поэтому сравниваем связи по названиям
    const linkTitles = async (client: typeof agent) => {
      const graph = await client.get("/api/graph");
      const titleById = new Map(
        (graph.body.nodes as NoteRef[]).map((node) => [node.id, node.title]),
      );

      return (graph.body.links as { source: number; target: number }[])
        .map((link) => `${titleById.get(link.source)} → ${titleById.get(link.target)}`)
        .sort();
    };

    expect(await linkTitles(agent)).toEqual(await linkTitles(ann.agent));
    expect((await agent.get("/api/tags")).body).toEqual((await ann.agent.get("/api/tags")).body);
  });

  it("две песочницы не видят данных друг друга", async () => {
    const first = await openSandbox("203.0.113.32");
    const second = await openSandbox("203.0.113.33");

    expect(first.user.id).not.toBe(second.user.id);

    const firstNotes: NoteRef[] = (await first.agent.get("/api/notes")).body;
    const secondNotes: NoteRef[] = (await second.agent.get("/api/notes")).body;
    const secondIds = new Set(secondNotes.map((note) => note.id));

    expect(firstNotes.some((note) => secondIds.has(note.id))).toBe(false);

    // Правка в одной песочнице не видна в другой
    const [note] = firstNotes;
    const edited = await first.agent
      .put(`/api/notes/${note?.id}`)
      .send({ title: note?.title, body: "Переписано в первой песочнице" });
    expect(edited.status).toBe(200);

    expect((await second.agent.get(`/api/notes/${note?.id}`)).status).toBe(404);

    const sameTitle = secondNotes.find((other) => other.title === note?.title);
    const secondNote = await second.agent.get(`/api/notes/${sameTitle?.id}`);
    expect(secondNote.body.body).not.toBe("Переписано в первой песочнице");
  });

  it("войти в песочницу по паролю нельзя", async () => {
    const { user } = await openSandbox("203.0.113.34");

    for (const password of ["!", "demo", "correct-horse-battery"]) {
      const res = await request(app)
        .post("/api/auth/login")
        .set("X-Forwarded-For", "203.0.113.35")
        .send({ email: user.email, password });

      expect(res.status).toBe(401);
      expect(sessionCookie(res)).toBeUndefined();
    }
  });

  it("у обычного пользователя expiresAt равен null", async () => {
    const { agent, user } = await registerUser(app, "ann@noda.test");

    expect(user).toEqual({ id: user.id, email: "ann@noda.test", expiresAt: null });
    expect((await agent.get("/api/auth/me")).body).toEqual(user);
  });

  it("после истечения срока в базе нет ни пользователя, ни его заметок, карточек и тегов", async () => {
    const expired = await openSandbox("203.0.113.36");
    const alive = await openSandbox("203.0.113.36");
    const regular = await registerUser(app, "ann@noda.test");
    await regular.agent.post("/api/notes").send({ title: "Своя", body: "#mine" });

    const noteIds = async (userId: number) => {
      const { rows } = await pool.query<{ id: number }>("select id from notes where user_id = $1", [userId]);
      return rows.map((row) => row.id);
    };
    const expiredNoteIds = await noteIds(expired.user.id);

    // Карточку создаёт только AI, поэтому кладём её прямо в базу
    await pool.query(
      "insert into cards (user_id, note_id, question, answer) values ($1, $2, 'Вопрос', 'Ответ')",
      [expired.user.id, expiredNoteIds[0]],
    );
    await pool.query("update users set expires_at = now() - interval '1 minute' where id = $1", [
      expired.user.id,
    ]);

    expect(await deleteExpiredSandboxes()).toBe(1);

    const { rows: users } = await pool.query<{ id: number }>("select id from users order by id");
    expect(users.map((user) => user.id)).toEqual([alive.user.id, regular.user.id]);

    for (const table of ["notes", "cards", "tags"]) {
      expect(await countRows(table, expired.user.id)).toBe(0);
    }

    // Связи и теги заметок хранятся без user_id: проверяем по id удалённых заметок
    const { rows: orphans } = await pool.query<{ count: number }>(
      `select (select count(*) from note_links where from_id = any($1) or to_id = any($1))
            + (select count(*) from note_tags where note_id = any($1)) as count`,
      [expiredNoteIds],
    );
    expect(Number(orphans[0]?.count)).toBe(0);

    // Живая песочница и обычный пользователь не тронуты
    expect(await countRows("notes", alive.user.id)).toBe(SEED_COUNT);
    expect(await countRows("notes", regular.user.id)).toBe(1);

    // Повторная очистка ничего не находит
    expect(await deleteExpiredSandboxes()).toBe(0);
  });

  it("6-я песочница за час с одного IP даёт 429, с другого IP работает", async () => {
    const ip = "203.0.113.40";

    for (let i = 0; i < 5; i++) await openSandbox(ip);

    const blocked = await request(app).post("/api/auth/demo").set("X-Forwarded-For", ip);

    expect(blocked.status).toBe(429);
    expect(blocked.body.message).toMatch(/Слишком много демо-входов/);
    expect(sessionCookie(blocked)).toBeUndefined();

    expect((await request(app).post("/api/auth/demo").set("X-Forwarded-For", "203.0.113.41")).status).toBe(
      201,
    );
  });
});
