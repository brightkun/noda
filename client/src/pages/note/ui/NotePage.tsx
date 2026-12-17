"use client";

import axios from "axios";
import { useParams } from "next/navigation";
import { useState } from "react";
import { Pencil } from "lucide-react";
import { TagList, useNote } from "@/entities/note";
import { DeleteNoteButton } from "@/features/delete-note";
import { GenerateQuestionsButton } from "@/features/generate-questions";
import { NoteForm } from "@/features/save-note";
import { Button } from "@/shared/ui/button";
import { LoadError } from "@/shared/ui/LoadError";
import { Skeleton } from "@/shared/ui/skeleton";
import { LocalGraph } from "@/widgets/local-graph";
import { NoteView } from "@/widgets/note-view";
import { SimilarNotes } from "@/widgets/similar-notes";

export const NotePage = () => {
  const params = useParams<{ id: string }>();
  const id = Number(params?.id);
  const { data: note, isPending, error } = useNote(id);
  const [isEditing, setIsEditing] = useState(false);

  if (isPending) {
    return (
      <div className="mx-auto flex max-w-2xl flex-col gap-4 px-6 py-10 md:px-10 md:py-14">
        <Skeleton className="h-9 w-2/3" />
        <Skeleton className="h-5 w-1/3" />
        <Skeleton className="mt-4 h-64 w-full" />
      </div>
    );
  }

  if (error || !note) {
    const isNotFound = axios.isAxiosError(error) && error.response?.status === 404;

    return (
      <div className="mx-auto max-w-2xl px-6 py-10 md:px-10 md:py-14">
        {isNotFound ? (
          <p role="alert" className="text-destructive">
            Заметка не найдена
          </p>
        ) : (
          <LoadError what="заметку" />
        )}
      </div>
    );
  }

  return (
    <div className="mx-auto flex max-w-2xl flex-col gap-8 px-6 py-10 md:px-10 md:py-14">
      <header className="flex flex-col gap-3">
        <h1 className="text-[2rem] leading-tight font-semibold tracking-tight">{note.title}</h1>
        <TagList tags={note.tags} />
        {!isEditing && (
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <GenerateQuestionsButton noteId={note.id} />
            <Button variant="ghost" onClick={() => setIsEditing(true)}>
              <Pencil aria-hidden />
              {/* на телефоне только иконка, чтобы ряд кнопок поместился в строку */}
              <span className="sr-only sm:not-sr-only">Редактировать</span>
            </Button>
            <DeleteNoteButton noteId={note.id} title={note.title} />
          </div>
        )}
      </header>

      {isEditing ? (
        <NoteForm
          note={note}
          onCancel={() => setIsEditing(false)}
          onSaved={() => setIsEditing(false)}
        />
      ) : (
        <>
          <NoteView note={note} />
          <LocalGraph noteId={note.id} />
          <SimilarNotes noteId={note.id} />
        </>
      )}
    </div>
  );
};
