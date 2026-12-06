"use client";

import { X } from "lucide-react";
import { useNoteFilterStore } from "@/features/filter-notes";
import { Button } from "@/shared/ui/button";
import { KnowledgeGraph } from "@/widgets/knowledge-graph";

// Граф занимает всё место, как окно инструмента в IDE: сверху только узкая строка
export const GraphPage = () => {
  const tag = useNoteFilterStore((state) => state.tag);
  const clearTag = useNoteFilterStore((state) => state.clearTag);

  return (
    <div className="flex h-full flex-col">
      <header className="flex min-h-11 shrink-0 flex-wrap items-center gap-x-4 gap-y-1 border-b px-4 py-2 md:px-6">
        <h1 className="font-semibold tracking-tight">Граф</h1>
        <p className="text-sm text-muted-foreground">
          Клик по заметке открывает её. Тег для фильтра выбирается в боковой панели.
        </p>

        {tag && (
          <Button
            variant="ghost"
            size="sm"
            className="ml-auto bg-marker text-foreground hover:bg-marker/70"
            onClick={clearTag}
          >
            #{tag}
            <X aria-hidden data-icon="inline-end" />
            <span className="sr-only">Сбросить фильтр</span>
          </Button>
        )}
      </header>

      <div className="min-h-0 flex-1">
        <KnowledgeGraph tag={tag} />
      </div>
    </div>
  );
};
