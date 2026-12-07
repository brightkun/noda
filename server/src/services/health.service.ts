import { pool } from "../plugins/pg";

// Пинг БД: бросит ошибку, если Postgres недоступен
export const pingDb = async () => {
  await pool.query("select 1");
};
