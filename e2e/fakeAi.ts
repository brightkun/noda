import { createServer } from "node:http";
import { text } from "node:stream/consumers";

const PORT = 20199;

export const FAKE_AI_URL = `http://localhost:${PORT}/v1`;

const QUESTIONS = {
  cards: [1, 2, 3].map((n) => ({
    question: `Тестовый вопрос ${n}?`,
    answer: `Эталонный ответ ${n}`,
  })),
};

const GRADE = { score: 4, feedback: "Тестовый отзыв: в целом верно." };

// Заглушка omniroute на время теста: CI не нужен ключ, а ответы всегда одинаковые.
// Запрос на вопросы отличаем от запроса на оценку по формату, который просит промпт
// (server/src/services/cards.service.ts)
export default async function startFakeAi() {
  const server = createServer(async (req, res) => {
    const body = await text(req);
    const reply = body.includes('{\\"cards\\"') ? QUESTIONS : body.includes('{\\"score\\"') ? GRADE : null;

    if (req.url !== "/v1/chat/completions" || !reply) {
      // Пишем сами: сервер текст ошибки шлюза в лог не берёт, в нём может быть текст заметки
      console.error(`Заглушка ИИ не знает запрос ${req.url}: ${body.slice(0, 300)}`);
      res.writeHead(501).end();
      return;
    }

    res
      .writeHead(200, { "Content-Type": "application/json" })
      .end(JSON.stringify({ choices: [{ message: { content: JSON.stringify(reply) } }] }));
  });

  await new Promise<void>((resolve, reject) => {
    server.once("error", reject).listen(PORT, resolve);
  });

  // Playwright вызовет эту функцию после тестов
  return () => {
    server.closeAllConnections();
    server.close();
  };
}
