import request from "supertest";
import { beforeEach, describe, expect, it } from "vitest";
import createApi from "../../src/createApi";
import { resetDb } from "../db";
import { PASSWORD, registerUser } from "../users";

// Счётчик попыток живёт в памяти процесса. Свой файл даёт свежий счётчик:
// Vitest заново загружает модули для каждого файла тестов
const app = createApi();

beforeEach(resetDb);

const EMAIL = "ann@noda.test";

// supertest ходит с 127.0.0.1, а loopback в trust proxy: Express берёт IP клиента
// из X-Forwarded-For, как за прокси Next. Адреса из TEST-NET-3, для документации
const login = (ip: string, password: string) =>
  request(app)
    .post("/api/auth/login")
    .set("X-Forwarded-For", ip)
    .send({ email: EMAIL, password });

describe("лимит попыток входа", () => {
  it("11-я неудачная попытка за 15 минут даёт 429, успешные входы не считаются", async () => {
    await registerUser(app, EMAIL);
    const ip = "203.0.113.10";
    const statuses: number[] = [];

    // 5 неудач, 3 успешных входа, ещё 5 неудач: если бы успехи считались, 429 пришёл бы раньше
    for (let i = 0; i < 5; i++) statuses.push((await login(ip, "wrong-password")).status);
    for (let i = 0; i < 3; i++) statuses.push((await login(ip, PASSWORD)).status);
    for (let i = 0; i < 5; i++) statuses.push((await login(ip, "wrong-password")).status);

    expect(statuses).toEqual([...Array(5).fill(401), ...Array(3).fill(200), ...Array(5).fill(401)]);

    const blocked = await login(ip, "wrong-password");

    expect(blocked.status).toBe(429);
    expect(blocked.body.message).toMatch(/Слишком много попыток/);

    // После блокировки не пускает и с верным паролем, иначе перебор продолжился бы
    expect((await login(ip, PASSWORD)).status).toBe(429);
  });

  it("лимит считается для каждого IP отдельно", async () => {
    await registerUser(app, EMAIL);

    for (let i = 0; i < 11; i++) await login("203.0.113.20", "wrong-password");

    expect((await login("203.0.113.20", "wrong-password")).status).toBe(429);
    expect((await login("203.0.113.21", "wrong-password")).status).toBe(401);
    expect((await login("203.0.113.21", PASSWORD)).status).toBe(200);
  });
});
