import request from "supertest";
import { beforeEach, describe, expect, it } from "vitest";
import createApi from "../../src/createApi";
import { resetDb } from "../db";
import { sessionCookie, uniqueIp } from "../users";

const app = createApi();

beforeEach(resetDb);

const demo = (site?: string) => {
  const req = request(app).post("/api/auth/demo").set("X-Forwarded-For", uniqueIp());

  return site === undefined ? req : req.set("Sec-Fetch-Site", site);
};

describe("запросы с чужого сайта", () => {
  it.each(["cross-site", "same-site"])("%s: сессия не создаётся, 403", async (site) => {
    const res = await demo(site);

    expect(res.status).toBe(403);
    expect(sessionCookie(res)).toBeUndefined();
  });

  it("свой сайт и клиент без заголовка проходят", async () => {
    expect((await demo("same-origin")).status).toBe(201);
    expect((await demo()).status).toBe(201);
  });

  it("читать можно: ссылка с чужого сайта открывается", async () => {
    expect((await request(app).get("/api/health").set("Sec-Fetch-Site", "cross-site")).status).toBe(200);
  });
});
