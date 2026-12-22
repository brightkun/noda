import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    include: ["test/**/*.test.ts"],
    // Перекрывают server/.env: process.loadEnvFile() не трогает уже заданные переменные.
    // Логин и пароль БД остаются из .env (локально) или из окружения (CI)
    env: {
      DB_NAME: process.env.TEST_DB_NAME ?? "noda_test",
      JWT_SECRET: "test-secret",
      // Настоящий шлюз в тестах не вызывается: fetch подменяется, адрес заведомо несуществующий
      OMNIROUTE_API_KEY: "test-key",
      OMNIROUTE_MODEL: "test-model",
      OMNIROUTE_BASE_URL: "http://omniroute.invalid/v1",
      // Эмбеддинги выключены: иначе каждое сохранение заметки ходило бы в шлюз
      // и съедало ответы из очереди mockGateway. Тесты эмбеддингов включают их сами (vi.stubEnv)
      OMNIROUTE_EMBEDDING_MODEL: "off",
      // Без строки на каждый запрос. Тесты лога включают info сами
      LOG_LEVEL: "error",
    },
    globalSetup: ["test/globalSetup.ts"],
    setupFiles: ["test/setup.ts"],
    // Тесты API делят одну базу и чистят её перед каждым тестом, поэтому файлы идут по очереди
    fileParallelism: false,
    // vi.spyOn снимается перед каждым тестом сам: шпион на console или fetch не протечёт в соседний тест
    restoreMocks: true,
    // То же для vi.stubEnv: переменная возвращается к значению из env выше
    unstubEnvs: true,
  },
});
