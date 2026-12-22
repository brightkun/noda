import { PoolClient } from "pg";
import { pool } from "../plugins/pg";
import { describeError, log } from "../utils/logger";
import { readSeedNotes } from "../utils/readSeedNotes";
import { embed, embeddingModel } from "./ai.service";
import { noteText } from "./embeddings.service";

// Копирует готовые векторы заметкам, текст которых совпадает с примером слово в слово.
// ИИ не вызывается. Если векторов ещё нет, у заметок просто остаётся null
export const copySeedEmbeddings = async (client: PoolClient, userId: number): Promise<void> => {
  await client.query(
    `update notes n set embedding = s.embedding
     from seed_embeddings s
     where n.user_id = $1 and s.model = $2
       and n.title = s.title and n.body = s.body`,
    [userId, embeddingModel()],
  );
};

// Считает векторы заметок-примеров, которых ещё нет: первый запуск, правка seed-notes
// или другая модель. Обычно всё уже посчитано, и запроса к ИИ не будет.
// Ошибку не бросает: false значит «не вышло, попробуйте позже»
export const prepareSeedEmbeddings = async (): Promise<boolean> => {
  const model = embeddingModel();

  if (!model) return true;

  try {
    const { rows: ready } = await pool.query<{ title: string; body: string }>(
      "select title, body from seed_embeddings where model = $1",
      [model],
    );
    const readyBodies = new Map(ready.map((note) => [note.title, note.body]));
    const missing = readSeedNotes().filter((note) => readyBodies.get(note.title) !== note.body);

    if (missing.length === 0) return true;

    const vectors = await embed(model, missing.map(noteText));

    for (const [i, note] of missing.entries()) {
      await pool.query(
        `insert into seed_embeddings (title, body, model, embedding)
         values ($1, $2, $3, $4::vector)
         on conflict (title) do update
         set body = excluded.body, model = excluded.model, embedding = excluded.embedding`,
        [note.title, note.body, model, JSON.stringify(vectors[i])],
      );
    }

    // Песочницы, открытые, пока векторов не было, тоже получают их
    await pool.query(
      `update notes n set embedding = s.embedding
       from seed_embeddings s
       where n.embedding is null and s.model = $1
         and n.title = s.title and n.body = s.body`,
      [model],
    );

    return true;
  } catch (err) {
    log.error("Эмбеддинги заметок-примеров не посчитаны", { error: describeError(err) });
    return false;
  }
};
