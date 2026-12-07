import { Pool } from "pg";
import { requireEnv } from "../config/env";

export const pool = new Pool({
  host: process.env.DB_HOST ?? "localhost",
  port: Number(process.env.DB_PORT) || 5432,
  database: requireEnv("DB_NAME"),
  user: requireEnv("DB_USER"),
  password: requireEnv("DB_PASSWORD"),
  // По умолчанию 0, то есть ждать вечно: если хост БД не отвечает, запрос висит,
  // а /api/health не может ответить 503
  connectionTimeoutMillis: 5000,
});
