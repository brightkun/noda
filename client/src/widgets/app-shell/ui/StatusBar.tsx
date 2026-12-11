"use client";

import { useGraph } from "@/entities/graph";
import { useNotes } from "@/entities/note";
import { useMe } from "@/entities/session";
import { useTags } from "@/entities/tag";
import { LogoutButton } from "@/features/auth";
import { ThemeToggle } from "@/features/toggle-theme";
import { plural } from "@/shared/lib/plural";

const Count = ({
  value,
  forms,
}: {
  value: number | undefined;
  forms: readonly [string, string, string];
}) =>
  value === undefined ? null : (
    <span className="tabular-nums">
      {value} {plural(value, forms)}
    </span>
  );

// Строка состояния как в IDE: размер базы знаний слева, аккаунт справа
export const StatusBar = () => {
  const { data: notes } = useNotes();
  const { data: graph } = useGraph(null);
  const { data: tags } = useTags();
  const { data: me } = useMe();

  return (
    <footer className="flex h-8 shrink-0 items-center gap-4 border-t border-sidebar-border bg-sidebar pr-1 pl-3 text-xs text-muted-foreground">
      <Count value={notes?.length} forms={["заметка", "заметки", "заметок"]} />
      <Count value={graph?.links.length} forms={["связь", "связи", "связей"]} />
      <span className="hidden sm:inline">
        <Count value={tags?.length} forms={["тег", "тега", "тегов"]} />
      </span>

      <div className="ml-auto flex min-w-0 items-center gap-1">
        {/* У песочницы email вида demo-<uuid>@noda.invalid: показывать его незачем */}
        <span className="hidden truncate pr-2 sm:inline" title={me?.email}>
          {me?.expiresAt ? "Демо-аккаунт" : me?.email}
        </span>
        <ThemeToggle className="size-7" />
        <LogoutButton className="size-7" />
      </div>
    </footer>
  );
};
