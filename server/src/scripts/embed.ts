import "../config/env";
import { pool } from "../plugins/pg";
import { embedPendingNotes } from "../services/embeddings.service";

// Досчитывает эмбеддинги всех заметок, у которых их нет: после сбоя ИИ
// или после миграции 004 на базе со старыми заметками. При смене модели
// или размерности сначала сбросить старые: update notes set embedding = null
const run = async () => {
  const { rows: users } = await pool.query<{ userId: number }>(
    `select distinct user_id as "userId" from notes where embedding is null order by user_id`,
  );

  let total = 0;

  for (const { userId } of users) {
    // Пачками, пока у пользователя есть что считать. 0 — всё посчитано или ИИ недоступен
    let saved = await embedPendingNotes(userId);

    while (saved > 0) {
      total += saved;
      saved = await embedPendingNotes(userId);
    }
  }

  const { rows } = await pool.query<{ left: number }>(
    "select count(*)::int as left from notes where embedding is null",
  );
  const left = rows[0]?.left ?? 0;

  console.log(`Эмбеддинги: посчитано ${total}, осталось без эмбеддинга ${left}`);
  await pool.end();

  // Остались непосчитанные — ненулевой код, чтобы сбой было видно в скриптах и CI
  if (left > 0) process.exitCode = 1;
};

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
