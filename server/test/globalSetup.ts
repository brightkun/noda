import { execSync } from "node:child_process";
import type { TestProject } from "vitest/node";
import { assertTestDb } from "./assertTestDb";

// Один раз перед всеми тестами: накатить схему на тестовую базу тем же раннером,
// что и в разработке (npm run db:migrate). Саму базу создают заранее (см. README)
export default function setup(project: TestProject) {
  const env = { ...process.env, ...project.config.env };
  assertTestDb(env.DB_NAME);

  execSync("npm run -s db:migrate", { env, stdio: "inherit" });
}
