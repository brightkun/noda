"use client";

import { useEffect, useRef } from "react";
import { forceCollide, forceX, forceY } from "d3-force";
import ForceGraph2D from "react-force-graph-2d";
import type { ForceGraphMethods, ForceGraphProps, NodeObject } from "react-force-graph-2d";
import type { GraphViewNode } from "../lib/nodeRadius";

// Обёртка нужна ради ref: через next/dynamic он теряется, а без него нельзя
// настроить силы и подогнать масштаб под граф
export default function ForceGraphCanvas({
  fitPadding = 90,
  ...props
}: ForceGraphProps<GraphViewNode> & { fitPadding?: number }) {
  const graphRef = useRef<ForceGraphMethods<GraphViewNode> | undefined>(undefined);
  const isFitted = useRef(false);

  useEffect(() => {
    const graph = graphRef.current;
    if (!graph) return;

    graph.d3Force("charge")?.strength(-180);
    graph.d3Force("link")?.distance(75);
    // запас вокруг круга под подпись, иначе узлы садятся на чужие названия
    graph.d3Force("collide", forceCollide<NodeObject<GraphViewNode>>((node) => node.radius + 12));
    // слабая тяга к центру: без неё цепочки и заметки без связей уезжают к краям,
    // и после подгонки масштаба основная часть графа становится мелкой
    graph.d3Force("x", forceX(0).strength(0.06));
    graph.d3Force("y", forceY(0).strength(0.06));
    graph.d3ReheatSimulation();
    isFitted.current = false;
  }, [props.graphData]);

  return (
    <ForceGraph2D
      ref={graphRef}
      {...props}
      // подгоняем масштаб один раз после раскладки, а не после каждого перетаскивания узла
      onEngineStop={() => {
        if (isFitted.current) return;
        isFitted.current = true;
        graphRef.current?.zoomToFit(400, fitPadding);
      }}
    />
  );
}
