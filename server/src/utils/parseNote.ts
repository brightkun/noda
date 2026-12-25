// "[" внутри названия запрещена (как и в noteBodySchema). Без этого запрета на тексте из одних "["
// поиск шёл заново до конца с каждой скобки, и заметка на 99 КБ занимала сервер на 5 секунд
const LINK_RE = /\[\[([^[\]]+)\]\]/g;
// тег начинается с буквы и стоит после пробела/начала строки: "# Заголовок" и "#1" не считаются
const TAG_RE = /(?:^|\s)#(\p{L}[\p{L}\p{N}_-]*)/gu;
// скобки в split: найденный код тоже попадает в массив, на нечётные места
const FENCED_SPLIT_RE = /(```[\s\S]*?```)/;
const INLINE_SPLIT_RE = /(`[^`\n]*`)/;

// ссылки и теги внутри кода — это примеры, а не настоящие связи
const stripCode = (body: string): string =>
  body.replace(/```[\s\S]*?```/g, "").replace(/`[^`\n]*`/g, "");

// Применяет fn только к тексту вне кода, сам код возвращает как был.
// Порядок тот же, что в stripCode: сначала блоки ```, потом `инлайн`
const mapOutsideCode = (body: string, fn: (text: string) => string): string =>
  body
    .split(FENCED_SPLIT_RE)
    .map((part, i) =>
      i % 2 === 1
        ? part
        : part
            .split(INLINE_SPLIT_RE)
            .map((piece, j) => (j % 2 === 1 ? piece : fn(piece)))
            .join(""),
    )
    .join("");

const unique = (values: string[]): string[] => Array.from(new Set(values));

// Названия в нижнем регистре: заметки сопоставляются без учёта регистра, как в Obsidian
export const extractLinkTitles = (body: string): string[] => {
  const titles = Array.from(
    stripCode(body).matchAll(LINK_RE),
    (match) => (match[1] ?? "").trim().toLowerCase(),
  );

  return unique(titles.filter(Boolean));
};

export const extractTags = (body: string): string[] => {
  const tags = Array.from(stripCode(body).matchAll(TAG_RE), (match) =>
    (match[1] ?? "").toLowerCase(),
  );

  return unique(tags.filter(Boolean));
};

// [[Старое название]] → [[Новое название]]. Сопоставление как в extractLinkTitles:
// без учёта регистра и пробелов по краям, ссылки внутри кода не трогаем
export const renameLinks = (
  body: string,
  oldTitle: string,
  newTitle: string,
): string => {
  const target = oldTitle.trim().toLowerCase();

  // функция вместо строки замены: иначе "$&" или "$1" в названии сработали бы как шаблон
  return mapOutsideCode(body, (text) =>
    text.replace(LINK_RE, (link, title: string) =>
      title.trim().toLowerCase() === target ? `[[${newTitle}]]` : link,
    ),
  );
};
