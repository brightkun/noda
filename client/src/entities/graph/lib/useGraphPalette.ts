"use client";

import { useTheme } from "next-themes";
import { GRAPH_PALETTES, type GraphPalette } from "./graphColors";

// Одна палитра на канвас и легенду, иначе цвета разойдутся при смене темы
export const useGraphPalette = (): GraphPalette => {
  const { resolvedTheme } = useTheme();

  return GRAPH_PALETTES[resolvedTheme === "light" ? "light" : "dark"];
};
