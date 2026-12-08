import jwt from "jsonwebtoken";
import request from "supertest";
import { beforeEach, describe, expect, it } from "vitest";
import createApi from "../../src/createApi";
import { JWT_SECRET, SESSION_COOKIE } from "../../src/config/auth";
import { resetDb } from "../db";
import { registerUser, sessionCookie } from "../users";

const app = createApi();

beforeEach(resetDb);

const base64url = (value: object) => Buffer.from(JSON.stringify(value)).toString("base64url");

const nowSeconds = () => Math.floor(Date.now() / 1000);

// Запрос к закрытому API с заданным токеном в куке, без agent
const getNotesWithToken = (token: string) =>
  request(app).get("/api/notes").set("Cookie", `${SESSION_COOKIE}=${token}`);

describe("сессия", () => {
  it("после выхода закрытый API отвечает 401", async () => {
    const { agent } = await registerUser(app, "ann@noda.test");

    expect((await agent.get("/api/notes")).status).toBe(200);

    const logout = await agent.post("/api/auth/logout");

    expect(logout.status).toBe(204);
    // Браузер удаляет куку, срок которой уже прошёл
    expect(sessionCookie(logout)).toMatch(/Expires=Thu, 01 Jan 1970/);

    expect((await agent.get("/api/notes")).status).toBe(401);
    expect((await agent.get("/api/auth/me")).status).toBe(401);
  });

  it("настоящий токен пускает: значит, 401 ниже из-за подделки, а не из-за сборки токена", async () => {
    const { user } = await registerUser(app, "ann@noda.test");
    const token = jwt.sign({}, JWT_SECRET, { subject: String(user.id), algorithm: "HS256" });

    expect((await getNotesWithToken(token)).status).toBe(200);
  });

  // Каждый токен указывает на существующего пользователя: отказ должен быть из-за самого токена
  const forgedTokens: [string, (userId: string) => string][] = [
    ["подписан чужим секретом", (sub) => jwt.sign({}, "not-the-secret", { subject: sub, algorithm: "HS256" })],
    // Без подписи: библиотека с alg=none поверила бы любому sub
    [
      "alg=none без подписи",
      (sub) => `${base64url({ alg: "none", typ: "JWT" })}.${base64url({ sub, exp: nowSeconds() + 3600 })}.`,
    ],
    [
      "подпись от другого payload",
      (sub) => {
        const [header, , signature] = jwt.sign({}, JWT_SECRET, { subject: "999", algorithm: "HS256" }).split(".");
        return `${header}.${base64url({ sub, exp: nowSeconds() + 3600 })}.${signature}`;
      },
    ],
    ["истёк срок", (sub) => jwt.sign({ exp: nowSeconds() - 60 }, JWT_SECRET, { subject: sub, algorithm: "HS256" })],
    ["не JWT", () => "not-a-jwt"],
  ];

  it.each(forgedTokens)("токен «%s» даёт 401 и стирает куку", async (_name, makeToken) => {
    const { user } = await registerUser(app, "ann@noda.test");

    const res = await getNotesWithToken(makeToken(String(user.id)));

    expect(res.status).toBe(401);
    // Иначе proxy.ts на клиенте видит куку, пускает на страницы, и вход крутится по кругу
    expect(sessionCookie(res)).toMatch(/Expires=Thu, 01 Jan 1970/);
  });
});
