"use client";

import { useRouter } from "next/navigation";
import { GraphCanvas, useGraph } from "@/entities/graph";
import { useElementSize } from "@/shared/lib/useElementSize";
import { LoadError } from "@/shared/ui/LoadError";
import { Skeleton } from "@/shared/ui/skeleton";

// Граф всей базы для /graph: загрузка, пустое состояние и переход к заметке.
// Отрисовка в общем GraphCanvas, его же использует локальный граф заметки
export const KnowledgeGraph = ({ tag }: { tag: string | null }) => {
  const router = useRouter();
  const { ref, size } = useElementSize<HTMLDivElement>();
  const { data, isPending, isError } = useGraph(tag);

  return (
    <div
      ref={ref}
      role="img"
      aria-label="Граф связей между заметками. Список заметок доступен в боковой панели."
      className="relative h-full w-full overflow-hidden"
    >
      {isPending && <Skeleton className="absolute inset-0 rounded-none" />}

      {isError && <LoadError what="граф" className="p-6" />}

      {data && data.nodes.length === 0 && (
        <p className="p-6 text-sm text-muted-foreground">
          {tag ? `Нет заметок с тегом #${tag}.` : "Заметок пока нет."}
        </p>
      )}

      {data && data.nodes.length > 0 && size.width > 0 && (
        <GraphCanvas
          data={data}
          width={size.width}
          height={size.height}
          onNodeClick={(id) => router.push(`/notes/${id}`)}
        />
      )}
    </div>
  );
};
