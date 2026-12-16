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
  // цвета 6 самых частых тегов по порядку частоты; узлы остальных тегов серые (node)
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
    // синий и оранжевый первыми: их различают и при нарушении цветовосприятия.
    // Первые три цвета различимы попарно и при дальтонизме, у 4–6 опора на легенду
    tags: ["#338ced", "#e76624", "#00a888", "#d28e05", "#e24d8b", "#0aac23"],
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
    tags: ["#257de0", "#f47230", "#00b894", "#f2a600", "#ee7fac", "#008a17"],
  },
};

// Цвет группы из tagColors: 0–5 топ-тегов, остальное серое
export const groupColor = (group: number, palette: GraphPalette): string =>
  palette.tags[group] ?? palette.node;

// Шрифт из next/font получает своё имя семейства, поэтому берём его из CSS-переменной
let fontFamily: string | undefined;
export const graphFontFamily = (): string => {
  fontFamily ??=
    getComputedStyle(document.documentElement).getPropertyValue("--font-plex-sans").trim() ||
    "sans-serif";

  return fontFamily;
};
