import "../config/env";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { pool } from "../plugins/pg";

const MIGRATIONS_DIR = join(__dirname, "../../db/migrations");

// Ключ advisory lock: любое число, лишь бы одно на все запуски db:migrate
const LOCK_KEY = 20261207;

const run = async () => {
  const client = await pool.connect();

  try {
    // Второй одновременный запуск ждёт здесь, пока первый не закончит
    await client.query("select pg_advisory_lock($1)", [LOCK_KEY]);

    await client.query(`
      create table if not exists schema_migrations (
        name text primary key,
        applied_at timestamptz not null default now()
      )
    `);

    const { rows } = await client.query<{ name: string }>(
      "select name from schema_migrations",
    );
    const applied = new Set(rows.map((row) => row.name));

    // Порядок задаёт префикс NNN_ в имени файла
    const pending = readdirSync(MIGRATIONS_DIR)
      .filter((file) => file.endsWith(".sql") && !applied.has(file))
      .sort();

    for (const file of pending) {
      const sql = readFileSync(join(MIGRATIONS_DIR, file), "utf-8");

      try {
        await client.query("begin");
        await client.query(sql);
        await client.query("insert into schema_migrations (name) values ($1)", [file]);
        await client.query("commit");
      } catch (err) {
        await client.query("rollback");
        throw new Error(`Миграция ${file} не применена, изменения откачены`, { cause: err });
      }

      console.log(`Применена ${file}`);
    }

    if (pending.length === 0) {
      console.log("Новых миграций нет");
    }
  } finally {
    // true закрывает соединение, а с ним снимается и advisory lock
    client.release(true);
    await pool.end();
  }
};

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
