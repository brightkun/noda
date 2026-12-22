import { randomBytes } from "node:crypto";
import { defineConfig, devices } from "@playwright/test";
import { FAKE_AI_URL } from "./fakeAi";

// Задан — проверяем уже запущенное приложение (прод или docker compose) с его настоящим ИИ.
// Не задан — поднимаем сервер, клиент и заглушку ИИ сами
const externalUrl = process.env.E2E_BASE_URL;

const CLIENT_URL = "http://localhost:3000";
const SERVER_URL = "http://localhost:5000";

export default defineConfig({
  testDir: "./tests",
  // Сценарий один и длинный, а настоящий ИИ отвечает до 10–20 с на запрос
  timeout: externalUrl ? 180_000 : 60_000,
  expect: { timeout: 10_000 },
  forbidOnly: !!process.env.CI,
  // Без повторов: тест, который проходит со второго раза, скрывает настоящую проблему
  retries: 0,
  reporter: process.env.CI ? [["github"], ["html", { open: "never" }]] : "list",
  use: {
    ...devices["Desktop Chrome"],
    baseURL: externalUrl ?? CLIENT_URL,
    trace: "retain-on-failure",
  },
  ...(!externalUrl && {
    globalSetup: "./fakeAi.ts",
    // reuseExistingServer: false — если порт занят (запущен npm run dev), тест не стартует.
    // Иначе он пошёл бы в рабочую базу и к настоящему ИИ
    webServer: [
      {
        name: "server",
        command: "npm run db:migrate && npm run build && npm start",
        cwd: "../server",
        url: `${SERVER_URL}/api/health`,
        reuseExistingServer: false,
        timeout: 120_000,
        // Эти значения важнее server/.env. DB_USER и DB_PASSWORD берутся оттуда (в CI — из job)
        env: {
          NODE_ENV: "production",
          PORT: "5000",
          DB_NAME: process.env.E2E_DB_NAME ?? "noda_e2e",
          JWT_SECRET: randomBytes(32).toString("hex"),
          OMNIROUTE_BASE_URL: FAKE_AI_URL,
          OMNIROUTE_API_KEY: "e2e",
          OMNIROUTE_MODEL: "e2e",
          OMNIROUTE_EMBEDDING_MODEL: "off",
        },
      },
      {
        name: "client",
        command: "npm run build && npm start",
        cwd: "../client",
        url: `${CLIENT_URL}/login`,
        reuseExistingServer: false,
        timeout: 180_000,
        env: { API_URL: SERVER_URL, NEXT_TELEMETRY_DISABLED: "1" },
      },
    ],
  }),
});
