export type SseEvent = {
  event: string;
  data: string;
};

// Разбирает накопленный текст потока на готовые события SSE.
// Событие — строки «event: имя» и «data: …», конец события — пустая строка.
// Сеть режет поток где угодно, поэтому хвост без пустой строки ещё не дошёл целиком:
// он возвращается в rest и склеивается со следующим куском
export const splitSseEvents = (buffer: string): { events: SseEvent[]; rest: string } => {
  const blocks = buffer.replace(/\r\n/g, "\n").split("\n\n");
  const rest = blocks.pop() ?? "";

  const events = blocks.flatMap((block) => {
    let event = "message";
    const data: string[] = [];

    for (const line of block.split("\n")) {
      if (line.startsWith("event:")) event = line.slice("event:".length).trim();
      else if (line.startsWith("data:")) data.push(line.slice("data:".length).replace(/^ /, ""));
    }

    // Блок без data (например, комментарий «: ping») событием не считается
    return data.length > 0 ? [{ event, data: data.join("\n") }] : [];
  });

  return { events, rest };
};
