import { createHash, randomBytes } from "node:crypto";
import { pool } from "../plugins/pg";

// 32 случайных байта не подобрать, поэтому хватает быстрого SHA-256 без соли.
// bcrypt нужен паролям: их придумывают люди, и они короткие
const TOKEN_BYTES = 32;

const hashToken = (token: string): Buffer => createHash("sha256").update(token).digest();

// Возвращает токен для куки. В базу попадает только хеш, второй раз токен взять неоткуда
export const createSession = async (userId: number, ttlSeconds: number): Promise<string> => {
  const token = randomBytes(TOKEN_BYTES).toString("base64url");

  await pool.query(
    `insert into sessions (token_hash, user_id, expires_at)
     values ($1, $2, now() + make_interval(secs => $3))`,
    [hashToken(token), userId, ttlSeconds],
  );

  return token;
};

// null, если такой сессии нет: чужой или старый токен, истёк срок, уже вышли
export const findSessionUserId = async (token: string): Promise<number | null> => {
  const { rows } = await pool.query<{ userId: number }>(
    `select user_id as "userId" from sessions where token_hash = $1 and expires_at > now()`,
    [hashToken(token)],
  );

  return rows[0]?.userId ?? null;
};

export const deleteSession = async (token: string): Promise<void> => {
  await pool.query("delete from sessions where token_hash = $1", [hashToken(token)]);
};

// «Выйти на всех устройствах»: все сессии пользователя, включая текущую
export const deleteUserSessions = async (userId: number): Promise<void> => {
  await pool.query("delete from sessions where user_id = $1", [userId]);
};

export const deleteExpiredSessions = async (): Promise<number> => {
  const { rowCount } = await pool.query("delete from sessions where expires_at <= now()");

  return rowCount ?? 0;
};
