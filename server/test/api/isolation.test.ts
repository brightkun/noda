import { beforeEach, describe, expect, it, vi } from "vitest";
import createApi from "../../src/createApi";
import { pool } from "../../src/plugins/pg";
import { resetDb } from "../db";
import { registerUser } from "../users";

const app = createApi();

beforeEach(resetDb);

type NoteRef = { id: number; title: string };

// Пользователь А: две связанные заметки с тегом #js и карточка к повторению на сегодня.
// Пользователь Б: своя заметка с тем же названием, что у А, и ссылкой на название заметки А
const setup = async () => {
  const ann = await registerUser(app, "ann@noda.test");
  const bob = await registerUser(app, "bob@noda.test");

  const closures = await ann.agent
    .post("/api/notes")
    .send({ title: "Замыкания", body: "Связано с [[Event Loop]] #js" });
  const eventLoop = await ann.agent.post("/api/notes").send({ title: "Event Loop", body: "#js" });

  // Карточки создаёт только AI, поэтому для проверки доступа кладём её прямо в базу
  const { rows } = await pool.query<{ id: number }>(
    `insert into cards (user_id, note_id, question, answer)
     values ($1, $2, 'Что такое замыкание?', 'Функция вместе с окружением')
     returning id`,
    [ann.user.id, closures.body.id],
  );

  const bobNote = await bob.agent
    .post("/api/notes")
    .send({ title: "Event Loop", body: "Своя заметка, ссылка на [[Замыкания]] #mine" });

  expect([closures.status, eventLoop.status, bobNote.status]).toEqual([201, 201, 201]);

  return {
    ann,
    bob,
    annNoteId: closures.body.id as number,
    annOtherNoteId: eventLoop.body.id as number,
    annCardId: rows[0]?.id,
    bobNoteId: bobNote.body.id as number,
  };
};

describe("изоляция пользователей", () => {
  it("чужая заметка и карточка по id дают 404 и не меняются", async () => {
    const { ann, bob, annNoteId, annCardId } = await setup();
    // Запрос к AI не должен уйти вообще: 404 раньше, чем вызов шлюза
    const fetchSpy = vi.spyOn(globalThis, "fetch");

    const statuses = [
      (await bob.agent.get(`/api/notes/${annNoteId}`)).status,
      (await bob.agent.put(`/api/notes/${annNoteId}`).send({ title: "Взлом", body: "" })).status,
      (await bob.agent.delete(`/api/notes/${annNoteId}`)).status,
      (await bob.agent.post(`/api/notes/${annNoteId}/questions`)).status,
      (await bob.agent.post(`/api/cards/${annCardId}/answer`).send({ answer: "Не знаю" })).status,
    ];

    expect(statuses).toEqual([404, 404, 404, 404, 404]);
    expect(fetchSpy).not.toHaveBeenCalled();

    const note = await ann.agent.get(`/api/notes/${annNoteId}`);

    expect(note.status).toBe(200);
    expect(note.body).toMatchObject({ title: "Замыкания", body: "Связано с [[Event Loop]] #js" });

    const { rows } = await pool.query("select interval_days from cards where id = $1", [annCardId]);
    expect(rows).toEqual([{ interval_days: 0 }]);
  });

  it("в списках, тегах, графе и повторении видны только свои данные", async () => {
    const { bob, bobNoteId } = await setup();

    const notes = await bob.agent.get("/api/notes");
    expect((notes.body as NoteRef[]).map((note) => note.id)).toEqual([bobNoteId]);

    expect((await bob.agent.get("/api/notes?tag=js")).body).toEqual([]);
    expect((await bob.agent.get("/api/tags")).body).toEqual([{ name: "mine", notesCount: 1 }]);

    const graph = await bob.agent.get("/api/graph");
    expect((graph.body.nodes as NoteRef[]).map((node) => node.id)).toEqual([bobNoteId]);
    expect(graph.body.links).toEqual([]);

    expect((await bob.agent.get("/api/review/today")).body).toEqual([]);
  });

  it("[[ссылка]] не связывается с заметкой другого пользователя", async () => {
    const { ann, bob, annNoteId, annOtherNoteId, bobNoteId } = await setup();

    // У Б есть «[[Замыкания]]», но такая заметка есть только у А: ссылка висит
    const bobNote = await bob.agent.get(`/api/notes/${bobNoteId}`);
    expect(bobNote.body.links).toEqual([]);

    // Заметка Б «Event Loop» не перехватила ссылку А на его собственную «Event Loop»
    const annNote = await ann.agent.get(`/api/notes/${annNoteId}`);
    expect(annNote.body.links).toEqual([{ id: annOtherNoteId, title: "Event Loop" }]);

    const annOther = await ann.agent.get(`/api/notes/${annOtherNoteId}`);
    expect(annOther.body.backlinks).toEqual([{ id: annNoteId, title: "Замыкания" }]);

    const annGraph = await ann.agent.get("/api/graph");
    expect(annGraph.body.links).toEqual([{ source: annNoteId, target: annOtherNoteId }]);

    // API читает связи с фильтром по user_id и спрятал бы такую связь, поэтому смотрим в саму базу
    const { rows } = await pool.query(
      `select l.from_id, l.to_id from note_links l
       join notes a on a.id = l.from_id
       join notes b on b.id = l.to_id
       where a.user_id <> b.user_id`,
    );
    expect(rows).toEqual([]);
  });
});
