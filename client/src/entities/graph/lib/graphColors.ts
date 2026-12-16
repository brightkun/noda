// Цвета для канваса задаются строками: CSS-переменные в canvas не работают.
// Значения совпадают с токенами в app/globals.css
export type GraphPalette = {
  // фон страницы: им обводятся подписи узлов
  background: string;
  text: string;
  textDim: string;
  node: string;
  nodeDim: string;
  link: string;
  linkDim: string;
  linkActive: string;
  tags: readonly string[];
};

export const GRAPH_PALETTES: Record<"dark" | "light", GraphPalette> = {
  dark: {
    background: "#1e1f22",
    text: "#d5d8de",
    textDim: "#5c616a",
    node: "#8a9099",
    nodeDim: "#33363b",
    link: "rgba(213, 216, 222, 0.22)",
    linkDim: "rgba(213, 216, 222, 0.05)",
    linkActive: "#e0ae4f",
    // приглушённые цвета подсветки синтаксиса, как в тёмных темах IDE
    tags: ["#e0ae4f", "#5fb8b2", "#7aa2e8", "#8cc46f", "#e07f9f"],
  },
  light: {
    background: "#ffffff",
    text: "#1e2227",
    textDim: "#a4a9b1",
    node: "#6b717b",
    nodeDim: "#dadde2",
    link: "rgba(30, 34, 39, 0.22)",
    linkDim: "rgba(30, 34, 39, 0.05)",
    linkActive: "#a86d00",
    tags: ["#c98a12", "#2f8f8a", "#3f74c9", "#5a9a3c", "#c4547a"],
  },
};

// Цвет узла зависит от первого тега, чтобы заметки одной темы были одного цвета
export const colorByTag = (
  tag: string | undefined,
  palette: GraphPalette,
): string => {
  if (!tag) return palette.node;

  let hash = 0;
  for (const char of tag) hash = (hash * 31 + char.charCodeAt(0)) >>> 0;

  return palette.tags[hash % palette.tags.length] ?? palette.node;
};

// Шрифт из next/font получает своё имя семейства, поэтому берём его из CSS-переменной
let fontFamily: string | undefined;
export const graphFontFamily = (): string => {
  fontFamily ??=
    getComputedStyle(document.documentElement).getPropertyValue("--font-plex-sans").trim() ||
    "sans-serif";

  return fontFamily;
};
