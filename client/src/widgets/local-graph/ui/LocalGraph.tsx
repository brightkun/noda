"use client";

import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { buildTagColoring, GraphCanvas, localSubgraph, useGraph } from "@/entities/graph";
import { useTags } from "@/entities/tag";
import { cn } from "@/shared/lib/utils";
import { useElementSize } from "@/shared/lib/useElementSize";
import { LoadError } from "@/shared/ui/LoadError";
import { Skeleton } from "@/shared/ui/skeleton";

const DEPTHS = [1, 2] as const;
type Depth = (typeof DEPTHS)[number];

// Блок «Связи» на странице заметки: она в центре и соседи на 1–2 шага.
// Подграф берётся из общего графа (тот же кэш, что у /graph), нового API нет
export const LocalGraph = ({ noteId }: { noteId: number }) => {
  const router = useRouter();
  const { ref, size } = useElementSize<HTMLDivElement>();
  const graph = useGraph(null);
  // те же частоты тегов, что у /graph: у заметки одинаковый цвет на обоих графах
  const tags = useTags();
  const [depth, setDepth] = useState<Depth>(1);

  const coloring = useMemo(() => buildTagColoring(tags.data ?? []), [tags.data]);
  const subgraph = useMemo(
    () => graph.data && localSubgraph(graph.data, noteId, depth),
    [graph.data, noteId, depth],
  );

  const isPending = graph.isPending || tags.isPending;
  const isError = graph.isError || tags.isError;
  // в подграфе только сама заметка: связей нет ни в одну сторону
  const isAlone = subgraph !== undefined && subgraph.nodes.length <= 1;

  return (
    <section aria-labelledby="local-graph-title" className="border-t pt-6">
      <div className="mb-3 flex items-center justify-between gap-4">
        <h2 id="local-graph-title" className="text-sm font-medium text-muted-foreground">
          Связи
        </h2>

        {!isAlone && (
          <div role="group" aria-label="Глубина связей" className="flex gap-0.5 text-xs">
            {DEPTHS.map((value) => (
              <button
                key={value}
                type="button"
                aria-pressed={depth === value}
                onClick={() => setDepth(value)}
                className={cn(
                  "rounded-md px-2 py-1 text-muted-foreground outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring/50",
                  depth === value && "bg-muted font-medium text-foreground",
                )}
              >
                {value === 1 ? "1 шаг" : "2 шага"}
              </button>
            ))}
          </div>
        )}
      </div>

      {isError && <LoadError what="связи" />}

      {isAlone && !isError && (
        <p className="text-sm text-muted-foreground">
          Пока нет связей. Сошлитесь на другую заметку через [[название]] в тексте — она появится
          здесь.
        </p>
      )}

      {!isError && !isAlone && (
        <div
          ref={ref}
          role="img"
          aria-label="Граф связей заметки: она в центре, вокруг заметки, связанные с ней."
          className="relative h-72 overflow-hidden rounded-lg border"
        >
          {isPending && <Skeleton className="absolute inset-0 rounded-none" />}

          {!isPending && subgraph && size.width > 0 && (
            <GraphCanvas
              data={subgraph}
              width={size.width}
              height={size.height}
              coloring={coloring}
              centerId={noteId}
              compact
              onNodeClick={(id) => {
                if (id !== noteId) router.push(`/notes/${id}`);
              }}
            />
          )}
        </div>
      )}
    </section>
  );
};
