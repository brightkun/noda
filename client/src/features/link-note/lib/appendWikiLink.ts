const SEE_ALSO = "См. также:";

// «Связать» дописывает [[ссылку]] в конец заметки строкой «См. также:».
// Если заметка уже кончается такой строкой, ссылка добавляется в неё через запятую,
// чтобы несколько связей не превращались в столбик отдельных абзацев
export const appendWikiLink = (body: string, title: string): string => {
  const text = body.trimEnd();
  const link = `[[${title}]]`;
  const lastLine = text.slice(text.lastIndexOf("\n") + 1);

  if (lastLine.startsWith(SEE_ALSO)) return `${text}, ${link}`;

  return text ? `${text}\n\n${SEE_ALSO} ${link}` : `${SEE_ALSO} ${link}`;
};
