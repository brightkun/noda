import type { GraphNode } from "@/entities/graph";

// Радиус считается один раз при загрузке данных: он нужен и для отрисовки,
// и для области клика, и для силы, которая не даёт узлам налезать друг на друга
export type GraphViewNode = GraphNode & { radius: number };

// чем больше связей, тем крупнее узел, но не больше чем для 8 связей
export const nodeRadius = (degree: number): number =>
  4 + Math.min(degree, 8) * 0.9;
