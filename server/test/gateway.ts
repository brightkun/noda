// Ответ шлюза omniroute в формате OpenAI chat/completions с заданным текстом модели.
// Каждый раз новый Response: тело читается один раз
export const gatewayReply = (content: string) =>
  new Response(JSON.stringify({ choices: [{ message: { content } }] }), {
    status: 200,
    headers: { "Content-Type": "application/json" },
  });
