import "../config/env";
import bcrypt from "bcryptjs";
import { pool } from "../plugins/pg";
import { DEMO_USER_ID } from "../config/demo";
import { waitForEmbeddings } from "../services/embeddings.service";
import { createNote, updateNote } from "../services/notes.service";
import { readSeedNotes } from "../utils/readSeedNotes";

const run = async () => {
  // Пароль демо-пользователя берём из DEMO_PASSWORD. Без него в password_hash
  // заглушка "!": это не хеш bcrypt, и войти демо-пользователем нельзя
  const demoPassword = process.env.DEMO_PASSWORD;
  const passwordHash = demoPassword ? await bcrypt.hash(demoPassword, 10) : "!";

  await pool.query(
    `insert into users (id, email, password_hash)
     values ($1, 'demo@noda.local', $2)
     on conflict (id) do update set password_hash = excluded.password_hash`,
    [DEMO_USER_ID, passwordHash],
  );
  await pool.query(
    "select setval(pg_get_serial_sequence('users', 'id'), greatest((select max(id) from users), 1))",
  );

  const notes = readSeedNotes();

  // Порядок не важен: входящие связи пересчитываются при сохранении каждой заметки
  for (const { title, body } of notes) {
    const { rows } = await pool.query<{ id: number }>(
      "select id from notes where user_id = $1 and title = $2",
      [DEMO_USER_ID, title],
    );
    const existing = rows[0];

    if (existing) {
      await updateNote(DEMO_USER_ID, existing.id, { title, body });
    } else {
      await createNote(DEMO_USER_ID, { title, body });
    }
  }

  console.log(`Сид: ${notes.length} заметок`);
  // Эмбеддинги считаются в фоне: дожидаемся, пока соединение с базой ещё открыто
  await waitForEmbeddings();
  await pool.end();
};

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
