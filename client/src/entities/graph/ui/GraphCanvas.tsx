"use client";

import dynamic from "next/dynamic";
import { useMemo, useState } from "react";
import type { GraphData } from "../model/types";
import { graphFontFamily, groupColor } from "../lib/graphColors";
import { buildNeighbors, linkEndId } from "../lib/neighbors";
import { nodeRadius, type GraphViewNode } from "../lib/nodeRadius";
import { colorGroup, type TagColoring } from "../lib/tagColors";
import { useGraphPalette } from "../lib/useGraphPalette";

// Библиотека трогает window, поэтому без SSR
const ForceGraph2D = dynamic(() => import("./ForceGraphCanvas"), {
  ssr: false,
});

type GraphCanvasProps = {
  data: GraphData;
  width: number;
  height: number;
  onNodeClick: (id: number) => void;
  coloring: TagColoring;
  // группа цвета из легенды: её узлы яркие, остальные приглушены, но кликабельны
  highlightedGroup?: number | null;
  // заметка, вокруг которой построен локальный граф: обводится кольцом
  centerId?: number | null;
  // встроенный в страницу граф: без масштаба и сдвига, иначе колесо и свайп
  // крутят граф вместо страницы; крупнее 2× не увеличиваем, когда узлов мало
  compact?: boolean;
};

// Общий движок графа: узлы, подписи, цвета и подсветка соседей.
// Загрузку, пустое состояние и переходы решает тот, кто его встраивает
export const GraphCanvas = ({
  data,
  width,
  height,
  onNodeClick,
  coloring,
  highlightedGroup = null,
  centerId = null,
  compact = false,
}: GraphCanvasProps) => {
  const [hoveredId, setHoveredId] = useState<number | null>(null);
  const palette = useGraphPalette();

  const neighbors = useMemo(() => buildNeighbors(data.nodes, data.links), [data]);

  // Библиотека мутирует узлы и связи (добавляет x, y), поэтому отдаём копию:
  // иначе испортим данные в кэше React Query
  const graphData = useMemo(
    () => ({
      nodes: data.nodes.map(
        (node): GraphViewNode => ({
          ...node,
          radius: nodeRadius(neighbors.get(node.id)?.size ?? 0),
          group: colorGroup(node.tags, coloring),
          // центр локального графа закреплён в начале координат, соседи раскладываются вокруг
          ...(node.id === centerId && { fx: 0, fy: 0 }),
        }),
      ),
      links: data.links.map((link) => ({ ...link })),
    }),
    [data, neighbors, coloring, centerId],
  );

  const groupById = useMemo(
    () => new Map(graphData.nodes.map((node) => [node.id, node.group])),
    [graphData],
  );

  // Наведение важнее подсветки из легенды: показывает соседей узла под курсором,
  // даже если он сейчас приглушён
  const isActive = (id: number | undefined) => {
    if (hoveredId !== null) {
      return id === hoveredId || (id !== undefined && neighbors.get(hoveredId)?.has(id) === true);
    }
    if (highlightedGroup !== null) {
      return id !== undefined && groupById.get(id) === highlightedGroup;
    }
    return true;
  };

  return (
    <ForceGraph2D
      width={width}
      height={height}
      graphData={graphData}
      backgroundColor="rgba(0,0,0,0)"
      cooldownTicks={120}
      fitPadding={compact ? 40 : 90}
      {...(compact && { maxZoom: 2 })}
      enableZoomInteraction={!compact}
      enablePanInteraction={!compact}
      nodeLabel={() => ""}
      linkColor={(link) =>
        isActive(linkEndId(link.source)) && isActive(linkEndId(link.target))
          ? hoveredId === null
            ? palette.link
            : palette.linkActive
          : palette.linkDim
      }
      linkDirectionalArrowLength={4}
      linkDirectionalArrowRelPos={1}
      onNodeHover={(node) => setHoveredId(node?.id ?? null)}
      onNodeClick={(node) => onNodeClick(node.id)}
      nodeCanvasObjectMode={() => "replace"}
      nodeCanvasObject={(node, ctx, globalScale) => {
        if (node.x === undefined || node.y === undefined) return;

        const active = isActive(node.id);

        ctx.beginPath();
        ctx.arc(node.x, node.y, node.radius, 0, 2 * Math.PI);
        ctx.fillStyle = active ? groupColor(node.group, palette) : palette.nodeDim;
        ctx.fill();

        if (node.id === centerId) {
          ctx.beginPath();
          ctx.arc(node.x, node.y, node.radius + 3 / globalScale, 0, 2 * Math.PI);
          ctx.lineWidth = 2 / globalScale;
          ctx.strokeStyle = palette.text;
          ctx.stroke();
        }

        // подписи прячем только при сильном отдалении, иначе граф на 15-30 узлов «немой»
        if (globalScale < 0.35 && node.id !== hoveredId) return;

        ctx.font = `${12 / globalScale}px ${graphFontFamily()}`;
        ctx.textAlign = "center";
        ctx.textBaseline = "top";
        const labelY = node.y + node.radius + 2 / globalScale;

        // обводка цветом фона стирает линии под текстом, как в Obsidian
        ctx.lineJoin = "round";
        ctx.lineWidth = 4 / globalScale;
        ctx.strokeStyle = palette.background;
        ctx.strokeText(node.title, node.x, labelY);

        ctx.fillStyle = active ? palette.text : palette.textDim;
        ctx.fillText(node.title, node.x, labelY);
      }}
      nodePointerAreaPaint={(node, color, ctx) => {
        if (node.x === undefined || node.y === undefined) return;

        ctx.beginPath();
        ctx.arc(node.x, node.y, node.radius + 2, 0, 2 * Math.PI);
        ctx.fillStyle = color;
        ctx.fill();
      }}
    />
  );
};
