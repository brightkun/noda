import { cn } from "@/shared/lib/utils";

// Теги простым текстом, без плашек: они подсказывают тему, а не спорят с названием
export const TagList = ({ tags, className }: { tags: string[]; className?: string }) => {
  if (tags.length === 0) return null;

  return (
    <ul className={cn("flex flex-wrap gap-x-2.5 gap-y-1 text-sm text-muted-foreground", className)}>
      {tags.map((tag) => (
        <li key={tag}>#{tag}</li>
      ))}
    </ul>
  );
};
