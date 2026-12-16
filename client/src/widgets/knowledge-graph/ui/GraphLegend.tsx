"use client";

import { groupColor, OTHER_GROUP, useGraphPalette } from "@/entities/graph";
import { cn } from "@/shared/lib/utils";

type GraphLegendProps = {
  top: readonly string[];
  // число заметок на графе в каждой группе, индекс = номер группы
  counts: readonly number[];
  highlighted: number | null;
  onToggle: (group: number) => void;
};

// Легенда цветов: цвет узла = главный тег заметки. Клик подсвечивает группу,
// повторный снимает подсветку. Пустые группы (например, при фильтре по тегу) не показываем
export const GraphLegend = ({ top, counts, highlighted, onToggle }: GraphLegendProps) => {
  const palette = useGraphPalette();

  const items = [
    ...top.map((name, group) => ({ group, label: `#${name}` })),
    { group: OTHER_GROUP, label: "другие" },
  ].filter(({ group }) => (counts[group] ?? 0) > 0);

  if (items.length === 0) return null;

  return (
    <section
      aria-label="Легенда цветов графа"
      className="absolute bottom-3 left-3 max-w-[calc(100%-1.5rem)] rounded-lg border bg-background/90 p-2 text-xs shadow-sm backdrop-blur-sm"
    >
      <p className="px-1.5 pb-1 text-muted-foreground">Цвет — главный тег заметки</p>
      <ul className="flex flex-wrap gap-0.5 md:flex-col">
        {items.map(({ group, label }) => (
          <li key={group}>
            <button
              type="button"
              aria-pressed={highlighted === group}
              onClick={() => onToggle(group)}
              className={cn(
                "flex w-full items-center gap-2 rounded-md px-1.5 py-1 text-left outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring/50",
                highlighted === group && "bg-muted font-medium",
                highlighted !== null && highlighted !== group && "text-muted-foreground",
              )}
            >
              <span
                aria-hidden
                className="size-2.5 shrink-0 rounded-full"
                style={{ backgroundColor: groupColor(group, palette) }}
              />
              <span className="truncate">{label}</span>
              <span className="ml-auto pl-2 tabular-nums text-muted-foreground">
                {counts[group]}
              </span>
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
};
