import { beforeEach, describe, expect, it, vi } from "vitest";
import createApi from "../../src/createApi";
import { resetDb } from "../db";
import { registerUser } from "../users";

// Сбой посреди сохранения. vi.mock поднимается выше импортов, поэтому общий флаг
// создаём через vi.hoisted: обычная переменная к тому моменту ещё не объявлена
const failure = vi.hoisted(() => ({ onBody: null as string | null }));

// Разбор тегов падает на теле переименованной заметки. Он идёт последним, после
// перезаписи ссылок в других заметках: так видно, что и они откатываются
vi.mock("../../src/utils/parseNote", async (importOriginal) => {
  // Тип модуля через typeof import: import("…") как выражение tsc в CommonJS-проекте требует .js
  const actual = await importOriginal<typeof import("../../src/utils/parseNote")>();

  return {
    ...actual,
    extractTags: (body: string) => {
      if (body === failure.onBody) throw new Error("Сбой посреди сохранения");
      return actual.extractTags(body);
    },
  };
});

const app = createApi();

beforeEach(async () => {
  failure.onBody = null;
  await resetDb();
});

type NoteRef = { id: number; title: string };

const TARGET_BODY = "Тело заметки В";
const CODE_BLOCK = "```\n[[Сортировка]]\n```";
const ALGORITHMS_BODY = `См. [[Сортировка]].\n\n${CODE_BLOCK}`;
const TASKS_BODY = "Про [[ сортировка ]] #practice";

// Заметки А «Алгоритмы» и Б «Задачи» ссылаются на В «Сортировка», у А есть ссылка в коде.
// У другого пользователя своя «[[Сортировка]]»: её переименование трогать не должно
const setup = async () => {
  const ann = await registerUser(app, "ann@noda.test");
  const bob = await registerUser(app, "bob@noda.test");

  const create = async (agent: typeof ann.agent, title: string, body: string) => {
    const res = await agent.post("/api/notes").send({ title, body });

    expect(res.status).toBe(201);
    return res.body.id as number;
  };

  const target = await create(ann.agent, "Сортировка", TARGET_BODY);
  const algorithms = await create(ann.agent, "Алгоритмы", ALGORITHMS_BODY);
  const tasks = await create(ann.agent, "Задачи", TASKS_BODY);
  const bobNote = await create(bob.agent, "Чужая", "Тоже про [[Сортировка]]");

  const getNote = async (id: number, agent = ann.agent) => (await agent.get(`/api/notes/${id}`)).body;

  return { ann, bob, target, algorithms, tasks, bobNote, getNote };
};

describe("переименование заметки (B4)", () => {
  it("ссылки в других заметках переписываются, связи на месте, код не тронут", async () => {
    const { ann, bob, target, algorithms, tasks, bobNote, getNote } = await setup();

    const res = await ann.agent
      .put(`/api/notes/${target}`)
      .send({ title: "Быстрая сортировка", body: TARGET_BODY });

    expect(res.status).toBe(200);
    expect(res.body.backlinks).toEqual([
      { id: algorithms, title: "Алгоритмы" },
      { id: tasks, title: "Задачи" },
    ]);

    expect((await getNote(algorithms)).body).toBe(`См. [[Быстрая сортировка]].\n\n${CODE_BLOCK}`);
    expect((await getNote(tasks)).body).toBe("Про [[Быстрая сортировка]] #practice");

    const graph = await ann.agent.get("/api/graph");
    expect(graph.body.links).toHaveLength(2);
    expect(graph.body.links).toEqual(
      expect.arrayContaining([
        { source: algorithms, target },
        { source: tasks, target },
      ]),
    );

    // Тег из перезаписанной заметки не потерялся
    expect((await ann.agent.get("/api/tags")).body).toEqual([{ name: "practice", notesCount: 1 }]);

    expect((await getNote(bobNote, bob.agent)).body).toBe("Тоже про [[Сортировка]]");
  });

  it("если новое название занято, ничего не меняется", async () => {
    const { ann, target, algorithms, tasks, getNote } = await setup();

    const res = await ann.agent
      .put(`/api/notes/${target}`)
      .send({ title: "Задачи", body: TARGET_BODY });

    expect(res.status).toBe(409);
    expect((await getNote(target)).title).toBe("Сортировка");
    expect((await getNote(algorithms)).body).toBe(ALGORITHMS_BODY);
    expect((await getNote(tasks)).body).toBe(TASKS_BODY);
  });

  it("если сохранение упало на середине, ни одна заметка не изменилась", async () => {
    const { ann, target, algorithms, tasks, getNote } = await setup();
    // Ошибку 500 сервер пишет в console.error: в выводе тестов этот шум не нужен
    vi.spyOn(console, "error").mockImplementation(() => {});
    failure.onBody = TARGET_BODY;

    const res = await ann.agent
      .put(`/api/notes/${target}`)
      .send({ title: "Быстрая сортировка", body: TARGET_BODY });

    expect(res.status).toBe(500);

    const targetNote = await getNote(target);
    expect(targetNote.title).toBe("Сортировка");
    expect((await getNote(algorithms)).body).toBe(ALGORITHMS_BODY);
    expect((await getNote(tasks)).body).toBe(TASKS_BODY);
    expect((targetNote.backlinks as NoteRef[]).map((note) => note.id)).toEqual([algorithms, tasks]);
  });
});
