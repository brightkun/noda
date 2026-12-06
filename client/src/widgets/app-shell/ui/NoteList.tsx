"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useFilteredNotes } from "@/features/filter-notes";
import { LoadError } from "@/shared/ui/LoadError";
import { Skeleton } from "@/shared/ui/skeleton";
import { sidebarRowClass } from "../lib/sidebarRowClass";

export const NoteList = () => {
  const pathname = usePathname();
  const { notes, total, isPending, isError } = useFilteredNotes();

  if (isPending) {
    return (
      <div className="flex flex-col gap-1.5 px-3" aria-label="Загрузка заметок">
        {Array.from({ length: 6 }, (_, index) => (
          <Skeleton key={index} className="h-7 w-full" />
        ))}
      </div>
    );
  }

  if (isError) return <LoadError what="заметки" className="px-4" />;

  if (notes.length === 0) {
    return (
      <p className="px-4 text-sm text-muted-foreground">
        {total === 0 ? "Заметок пока нет." : "Ничего не найдено."}
      </p>
    );
  }

  return (
    <nav aria-label="Заметки" className="min-h-0 flex-1 overflow-y-auto px-2 pb-2">
      <ul className="flex flex-col gap-px">
        {notes.map((note) => {
          const href = `/notes/${note.id}`;
          const isActive = pathname === href;

          return (
            <li key={note.id}>
              <Link
                href={href}
                aria-current={isActive ? "page" : undefined}
                className={sidebarRowClass(isActive)}
              >
                <span className="truncate">{note.title}</span>
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
};
