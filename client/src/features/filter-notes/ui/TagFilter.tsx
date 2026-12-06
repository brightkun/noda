"use client";

import { useTags } from "@/entities/tag";
import { cn } from "@/shared/lib/utils";
import { useNoteFilterStore } from "../model/useNoteFilterStore";

export const TagFilter = () => {
  const { data: tags } = useTags();
  const activeTag = useNoteFilterStore((state) => state.tag);
  const toggleTag = useNoteFilterStore((state) => state.toggleTag);

  if (!tags || tags.length === 0) return null;

  // Частые теги первыми: при десятках тегов сверху остаются самые полезные
  const sortedTags = [...tags].sort(
    (a, b) => b.notesCount - a.notesCount || a.name.localeCompare(b.name),
  );

  return (
    // max-h: блок тегов не вытесняет список заметок, остальное листается внутри
    <ul
      className="flex max-h-[4.25rem] flex-wrap gap-1 overflow-y-auto"
      aria-label="Фильтр по тегу"
    >
      {sortedTags.map((tag) => {
        const isActive = tag.name === activeTag;

        return (
          <li key={tag.name}>
            <button
              type="button"
              aria-pressed={isActive}
              onClick={() => toggleTag(tag.name)}
              className={cn(
                "inline-flex h-6 items-center gap-1 rounded-sm px-1.5 text-xs transition-colors outline-none focus-visible:ring-3 focus-visible:ring-ring/50",
                // выбранный тег выделен маркером, как выделяют слово в конспекте
                isActive
                  ? "bg-marker font-medium text-foreground"
                  : "text-muted-foreground hover:bg-sidebar-accent hover:text-foreground",
              )}
            >
              #{tag.name}
              <span className="tabular-nums opacity-70">{tag.notesCount}</span>
            </button>
          </li>
        );
      })}
    </ul>
  );
};
