import { beforeAll, describe, expect, it } from "vitest";
import createApi from "../../src/createApi";
import { pool } from "../../src/plugins/pg";
import { MAX_NOTES } from "../../src/services/notes.service";
import { resetDb } from "../db";
import { registerUser } from "../users";

// База чистится один раз на файл, причина та же, что в limits.test.ts
const app = createApi();

beforeAll(resetDb);

describe("пределы для заметок", () => {
  it("301-е изменение за час даёт 429, а другой пользователь сохраняет дальше", async () => {
    const ann = await registerUser(app, "write-ann@noda.test");
    const bob = await registerUser(app, "write-bob@noda.test");

    // Удаление несуществующей заметки: самый дешёвый запрос с тем же счётчиком
    for (let i = 0; i < 300; i++) {
      expect((await ann.agent.delete("/api/notes/999999")).status).toBe(404);
    }

    const blocked = await ann.agent.post("/api/notes").send({ title: "Лишняя" });

    expect(blocked.status).toBe(429);
    expect(blocked.body.message).toMatch(/не больше 300 раз в час/);
    // Читать заметки лимит не мешает
    expect((await ann.agent.get("/api/notes")).status).toBe(200);
    expect((await bob.agent.post("/api/notes").send({ title: "Обычная" })).status).toBe(201);
  });

  it(`заметку сверх ${MAX_NOTES} создать нельзя, править старые можно`, async () => {
    const { agent, user } = await registerUser(app, "many@noda.test");
    const { rows } = await pool.query<{ id: number }>(
      `insert into notes (user_id, title)
       select $1, 'Заметка ' || n from generate_series(1, $2::int) n returning id`,
      [user.id, MAX_NOTES - 1],
    );

    expect((await agent.post("/api/notes").send({ title: "Последняя" })).status).toBe(201);

    const refused = await agent.post("/api/notes").send({ title: "Лишняя" });

    expect(refused.status).toBe(400);
    expect(refused.body.message).toMatch(/не больше 500 заметок/);
    expect((await agent.put(`/api/notes/${rows[0]?.id}`).send({ title: "Новое имя" })).status).toBe(200);
  });
});
