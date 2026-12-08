import request from "supertest";
import { beforeEach, describe, expect, it } from "vitest";
import createApi from "../../src/createApi";
import { resetDb } from "../db";

const app = createApi();

beforeEach(resetDb);

describe("GET /api/health", () => {
  it("без входа отвечает 200, когда база доступна", async () => {
    const res = await request(app).get("/api/health");

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ status: "ok" });
  });

  it("остальной API без входа закрыт", async () => {
    const res = await request(app).get("/api/notes");

    expect(res.status).toBe(401);
  });
});
