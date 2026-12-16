"use client";

import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { buildTagColoring, countGroups, GraphCanvas, useGraph } from "@/entities/graph";
import { useTags } from "@/entities/tag";
import { useElementSize } from "@/shared/lib/useElementSize";
import { LoadError } from "@/shared/ui/LoadError";
import { Skeleton } from "@/shared/ui/skeleton";
import { GraphLegend } from "./GraphLegend";

// Граф всей базы для /graph: загрузка, пустое состояние, легенда и переход к заметке.
// Отрисовка в общем GraphCanvas, его же использует локальный граф заметки
export const KnowledgeGraph = ({ tag }: { tag: string | null }) => {
  const router = useRouter();
  const { ref, size } = useElementSize<HTMLDivElement>();
  const graph = useGraph(tag);
  // частоты тегов по всей базе: цвета не меняются при фильтре из сайдбара
  const tags = useTags();
  const [highlighted, setHighlighted] = useState<number | null>(null);

  const coloring = useMemo(() => buildTagColoring(tags.data ?? []), [tags.data]);
  const counts = useMemo(
    () => countGroups(graph.data?.nodes ?? [], coloring),
    [graph.data, coloring],
  );

  // после фильтра выбранной группы может не остаться на графе: тогда подсветки нет
  const activeHighlight =
    highlighted !== null && (counts[highlighted] ?? 0) > 0 ? highlighted : null;

  const data = graph.data;
  // без частот тегов цвета были бы неверными, поэтому ждём оба запроса
  const isPending = graph.isPending || tags.isPending;
  const isError = graph.isError || tags.isError;

  return (
    <div ref={ref} className="relative h-full w-full overflow-hidden">
      {isPending && <Skeleton className="absolute inset-0 rounded-none" />}

      {isError && <LoadError what="граф" className="p-6" />}

      {!isPending && !isError && data && data.nodes.length === 0 && (
        <p className="p-6 text-sm text-muted-foreground">
          {tag ? `Нет заметок с тегом #${tag}.` : "Заметок пока нет."}
        </p>
      )}

      {!isPending && !isError && data && data.nodes.length > 0 && size.width > 0 && (
        <>
          <div
            role="img"
            aria-label="Граф связей между заметками. Список заметок доступен в боковой панели."
          >
            <GraphCanvas
              data={data}
              width={size.width}
              height={size.height}
              coloring={coloring}
              highlightedGroup={activeHighlight}
              onNodeClick={(id) => router.push(`/notes/${id}`)}
            />
          </div>

          <GraphLegend
            top={coloring.top}
            counts={counts}
            highlighted={activeHighlight}
            onToggle={(group) => setHighlighted(group === activeHighlight ? null : group)}
          />
        </>
      )}
    </div>
  );
};
