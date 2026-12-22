"use client";

import Link from "next/link";
import { useSimilarNotes } from "@/entities/note";
import { LinkNoteButton } from "@/features/link-note";
import { LoadError } from "@/shared/ui/LoadError";
import { Skeleton } from "@/shared/ui/skeleton";

// Блок «Похожие заметки»: близкие по смыслу (по эмбеддингам) заметки, с которыми
// у этой ещё нет связи. Кнопка «Связать» дописывает [[ссылку]] — и связь появляется в графе
export const SimilarNotes = ({ noteId }: { noteId: number }) => {
  const { data, isPending, isError } = useSimilarNotes(noteId);
  const similar = data?.status === "ready" ? data.notes : undefined;

  return (
    <section aria-labelledby="similar-notes-title" className="border-t pt-6">
      <h2 id="similar-notes-title" className="text-sm font-medium text-muted-foreground">
        Похожие заметки
      </h2>
      <p className="mb-3 text-xs text-muted-foreground">
        ИИ подбирает заметки, близкие по смыслу, с которыми ещё нет связи.
      </p>

      {(isPending || data?.status === "pending") && (
        <div className="flex flex-col gap-2">
          <Skeleton className="h-7 w-2/3" />
          <Skeleton className="h-7 w-1/2" />
        </div>
      )}

      {isError && <LoadError what="похожие заметки" />}

      {data?.status === "unavailable" && (
        <p className="text-sm text-muted-foreground">
          ИИ ещё не обработал эту заметку. Похожие появятся позже.
        </p>
      )}

      {similar?.length === 0 && (
        <p className="text-sm text-muted-foreground">Похожих заметок без связи не нашлось.</p>
      )}

      {similar && similar.length > 0 && (
        <ul className="flex flex-col gap-2">
          {similar.map((item) => (
            <li key={item.id} className="flex items-center justify-between gap-3">
              <Link href={`/notes/${item.id}`} className="marker-link min-w-0 truncate">
                {item.title}
              </Link>
              <LinkNoteButton noteId={noteId} target={item} />
            </li>
          ))}
        </ul>
      )}
    </section>
  );
};
