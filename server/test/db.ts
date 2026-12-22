import { pool } from "../src/plugins/pg";
import { assertTestDb } from "./assertTestDb";

// Перед каждым тестом API: пустые таблицы, id снова с 1.
// Имя базы берём у самого соединения: так проверка не зависит от переменных окружения
export const resetDb = async (): Promise<void> => {
  const { rows } = await pool.query<{ name: string }>("select current_database() as name");
  assertTestDb(rows[0]?.name);

  await pool.query(
    "truncate users, sessions, notes, note_links, cards, tags, note_tags, seed_embeddings restart identity cascade",
  );
};
