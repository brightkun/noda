import { createHash } from "node:crypto";
import request from "supertest";
import { beforeEach, describe, expect, it, vi } from "vitest";
import createApi from "../../src/createApi";
import { SESSION_COOKIE, SESSION_TTL_SECONDS } from "../../src/config/auth";
import { pool } from "../../src/plugins/pg";
import { deleteExpiredSessions } from "../../src/services/session.service";
import { resetDb } from "../db";
import { PASSWORD, registerUser, sessionCookie, sessionToken, uniqueIp } from "../users";

const app = createApi();

beforeEach(resetDb);

// Запрос с заданным токеном в куке, без agent: так ходил бы тот, кто скопировал куку
const getNotesWithToken = (token: string) =>
  request(app).get("/api/notes").set("Cookie", `${SESSION_COOKIE}=${token}`);

// Ещё один вход тем же пользователем: другой браузер или устройство
const login = async (email: string) => {
  const res = await request(app)
    .post("/api/auth/login")
    .set("X-Forwarded-For", uniqueIp())
    .send({ email, password: PASSWORD });

  expect(res.status).toBe(200);
  return sessionToken(res);
};

const statuses = async (tokens: string[]) => {
  const responses = await Promise.all(tokens.map(getNotesWithToken));
  return responses.map((res) => res.status);
};

const countSessions = async () => {
  const { rows } = await pool.query<{ count: number }>("select count(*)::int as count from sessions");
  return rows[0]?.count;
};

// Браузер удаляет куку, срок которой уже прошёл
const CLEARED = /Expires=Thu, 01 Jan 1970/;

describe("сессия", () => {
  it("в базе лежит хеш токена и срок 7 дней, самого токена нет", async () => {
    await registerUser(app, "ann@noda.test");
    const token = await login("ann@noda.test");

    // 32 байта в base64url
    expect(token).toMatch(/^[\w-]{43}$/);

    const hash = createHash("sha256").update(token).digest("hex");
    const { rows } = await pool.query<{ ttl: number }>(
      `select extract(epoch from expires_at - now())::int as ttl
       from sessions where encode(token_hash, 'hex') = $1`,
      [hash],
    );
    expect(rows).toHaveLength(1);
    expect(Math.abs((rows[0]?.ttl ?? 0) - SESSION_TTL_SECONDS)).toBeLessThan(60);

    const { rows: dump } = await pool.query<{ text: string }>(
      "select string_agg(row_to_json(s)::text, '') as text from sessions s",
    );
    expect(dump[0]?.text).not.toContain(token);
  });

  it("каждый вход получает свой токен", async () => {
    await registerUser(app, "ann@noda.test");

    expect(await login("ann@noda.test")).not.toBe(await login("ann@noda.test"));
  });

  it("повторный вход в том же браузере завершает прежнюю сессию", async () => {
    await registerUser(app, "ann@noda.test");
    const first = await login("ann@noda.test");

    const res = await request(app)
      .post("/api/auth/login")
      .set("X-Forwarded-For", uniqueIp())
      .set("Cookie", `${SESSION_COOKIE}=${first}`)
      .send({ email: "ann@noda.test", password: PASSWORD });

    expect(await statuses([first, sessionToken(res)])).toEqual([401, 200]);
  });

  // Пользователь существует и вошёл: отказ должен быть из-за самого токена
  const badTokens: [string, (token: string) => string][] = [
    ["выдуманный, того же вида", () => "A".repeat(43)],
    ["настоящий, но с другим последним символом", (token) => token.slice(0, -1) + (token.endsWith("A") ? "E" : "A")],
    ["хеш из базы вместо токена", (token) => createHash("sha256").update(token).digest("hex")],
    ["старый JWT", () => "eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxIn0.c2lnbmF0dXJl"],
    ["пустой", () => ""],
  ];

  it.each(badTokens)("чужой токен «%s» даёт 401 и стирает куку", async (_name, makeToken) => {
    await registerUser(app, "ann@noda.test");
    const token = await login("ann@noda.test");

    const res = await getNotesWithToken(makeToken(token));

    expect(res.status).toBe(401);
    // Иначе proxy.ts на клиенте видит куку, пускает на страницы, и вход крутится по кругу
    expect(sessionCookie(res)).toMatch(CLEARED);
    expect(await statuses([token])).toEqual([200]);
  });

  it("истёкшая сессия даёт 401 и стирает куку, очистка удаляет только её", async () => {
    await registerUser(app, "ann@noda.test");
    const expired = await login("ann@noda.test");
    const alive = await login("ann@noda.test");
    await pool.query("update sessions set expires_at = now() - interval '1 second' where token_hash = $1", [
      createHash("sha256").update(expired).digest(),
    ]);

    const res = await getNotesWithToken(expired);
    expect(res.status).toBe(401);
    expect(sessionCookie(res)).toMatch(CLEARED);

    expect(await deleteExpiredSessions()).toBe(1);
    expect(await deleteExpiredSessions()).toBe(0);
    expect(await statuses([alive])).toEqual([200]);
  });

  it("сбой базы даёт 500 и не стирает куку: сессия могла остаться живой", async () => {
    await registerUser(app, "ann@noda.test");
    const token = await login("ann@noda.test");
    vi.spyOn(console, "error").mockImplementation(() => {});
    vi.spyOn(pool, "query").mockRejectedValueOnce(new Error("база пропала") as never);

    const res = await getNotesWithToken(token);

    expect(res.status).toBe(500);
    expect(sessionCookie(res)).toBeUndefined();
    expect(await statuses([token])).toEqual([200]);
  });
});

describe("выход", () => {
  it("старая кука после выхода даёт 401, вход на другом устройстве остаётся", async () => {
    await registerUser(app, "ann@noda.test");
    const token = await login("ann@noda.test");
    const otherDevice = await login("ann@noda.test");

    const logout = await request(app).post("/api/auth/logout").set("Cookie", `${SESSION_COOKIE}=${token}`);

    expect(logout.status).toBe(204);
    expect(sessionCookie(logout)).toMatch(CLEARED);
    expect(await statuses([token, otherDevice])).toEqual([401, 200]);
  });

  it("без куки и со старой кукой тоже отвечает 204", async () => {
    expect((await request(app).post("/api/auth/logout")).status).toBe(204);
    expect(
      (await request(app).post("/api/auth/logout").set("Cookie", `${SESSION_COOKIE}=gone`)).status,
    ).toBe(204);
  });

  it("«Выйти на всех устройствах» завершает все сессии пользователя и не трогает чужие", async () => {
    await registerUser(app, "ann@noda.test");
    const bob = await registerUser(app, "bob@noda.test");
    const phone = await login("ann@noda.test");
    const laptop = await login("ann@noda.test");

    const res = await request(app).post("/api/auth/logout-all").set("Cookie", `${SESSION_COOKIE}=${laptop}`);

    expect(res.status).toBe(204);
    expect(sessionCookie(res)).toMatch(CLEARED);
    expect(await statuses([phone, laptop])).toEqual([401, 401]);
    expect((await bob.agent.get("/api/notes")).status).toBe(200);
    expect(await countSessions()).toBe(1);

    // Аккаунт цел: можно войти снова
    expect(await statuses([await login("ann@noda.test")])).toEqual([200]);
  });

  it("«Выйти на всех устройствах» без сессии даёт 401 и никого не выводит", async () => {
    const { agent } = await registerUser(app, "ann@noda.test");

    expect((await request(app).post("/api/auth/logout-all")).status).toBe(401);
    expect((await agent.get("/api/notes")).status).toBe(200);
  });
});
