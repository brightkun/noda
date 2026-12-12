import { format } from "node:util";
import bcrypt from "bcryptjs";
import request from "supertest";
import { beforeEach, describe, expect, it, vi } from "vitest";
import createApi from "../../src/createApi";
import { pool } from "../../src/plugins/pg";
import { resetDb } from "../db";
import { PASSWORD, registerUser, sessionCookie, uniqueIp } from "../users";

const app = createApi();

beforeEach(resetDb);

describe("регистрация", () => {
  it("в базе хранится только bcrypt-хеш пароля", async () => {
    const { user } = await registerUser(app, "ann@noda.test");

    const { rows } = await pool.query<{ hash: string; row: string }>(
      "select password_hash as hash, row_to_json(u)::text as row from users u where id = $1",
      [user.id],
    );
    const hash = rows[0]?.hash ?? "";

    // $2b$ — bcrypt, 10 — cost, дальше 22 символа соли и 31 символ хеша
    expect(hash).toMatch(/^\$2[aby]\$10\$[./A-Za-z0-9]{53}$/);
    expect(await bcrypt.compare(PASSWORD, hash)).toBe(true);
    // Ни в одной колонке пользователя нет пароля открытым текстом
    expect(rows[0]?.row).not.toContain(PASSWORD);
  });

  it("повторная регистрация того же email в любом регистре даёт 409", async () => {
    await registerUser(app, "Ann@Noda.test");

    const res = await request(app)
      .post("/api/auth/register")
      .set("X-Forwarded-For", uniqueIp())
      .send({ email: "  ANN@noda.TEST ", password: PASSWORD });

    expect(res.status).toBe(409);
    expect(res.body).toEqual({ message: "Пользователь с таким email уже есть" });

    const { rows } = await pool.query("select email from users");
    expect(rows).toEqual([{ email: "ann@noda.test" }]);
  });

  it("пароль не попадает ни в логи, ни в ответы", async () => {
    const methods = ["log", "info", "warn", "error", "debug"] as const;
    const spies = methods.map((method) =>
      vi.spyOn(console, method).mockImplementation(() => {}),
    );
    const wrongPassword = "wrong-horse-battery";

    // Все ветки входа и регистрации, включая ошибки: в них логирование вероятнее всего
    const register = (email: string) =>
      request(app).post("/api/auth/register").set("X-Forwarded-For", uniqueIp()).send({ email, password: PASSWORD });

    const responses = [
      await register("ann@noda.test"),
      await register("ann@noda.test"),
      await register("не email"),
      await request(app).post("/api/auth/login").send({ email: "ann@noda.test", password: PASSWORD }),
      await request(app).post("/api/auth/login").send({ email: "ann@noda.test", password: wrongPassword }),
      await request(app).post("/api/auth/login").send({ email: "bob@noda.test", password: wrongPassword }),
    ];

    expect(responses.map((res) => res.status)).toEqual([201, 409, 400, 200, 401, 401]);

    // format склеивает аргументы так же, как их напечатал бы console
    const logged = spies.flatMap((spy) => spy.mock.calls.map((args) => format(...args)));

    for (const text of [...logged, ...responses.map((res) => res.text)]) {
      expect(text).not.toContain(PASSWORD);
      expect(text).not.toContain(wrongPassword);
    }
  });
});

describe("вход", () => {
  it("неверный пароль и неизвестный email дают один и тот же ответ", async () => {
    await registerUser(app, "ann@noda.test");

    const wrongPassword = await request(app)
      .post("/api/auth/login")
      .send({ email: "ann@noda.test", password: "wrong-horse-battery" });
    const unknownEmail = await request(app)
      .post("/api/auth/login")
      .send({ email: "bob@noda.test", password: PASSWORD });

    expect(wrongPassword.status).toBe(401);
    expect(unknownEmail.status).toBe(401);
    expect(unknownEmail.body).toEqual(wrongPassword.body);
    expect(sessionCookie(wrongPassword)).toBeUndefined();
  });

  it("ставит куку сессии с HttpOnly, и с ней открывается /me", async () => {
    const { user } = await registerUser(app, "ann@noda.test");
    const agent = request.agent(app);

    const res = await agent
      .post("/api/auth/login")
      .send({ email: "ANN@noda.test", password: PASSWORD });

    expect(res.status).toBe(200);
    expect(sessionCookie(res)).toMatch(/;\s*HttpOnly/i);
    expect(sessionCookie(res)).toMatch(/;\s*SameSite=Lax/i);

    const me = await agent.get("/api/auth/me");

    expect(me.status).toBe(200);
    expect(me.body).toEqual(user);
  });

  it("регистрация тоже ставит куку с HttpOnly", async () => {
    const res = await request(app)
      .post("/api/auth/register")
      .set("X-Forwarded-For", uniqueIp())
      .send({ email: "ann@noda.test", password: PASSWORD });

    expect(res.status).toBe(201);
    expect(sessionCookie(res)).toMatch(/;\s*HttpOnly/i);
  });
});
