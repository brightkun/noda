"use client";

import { useIsMutating, useMutation, useQueryClient } from "@tanstack/react-query";
import { Link2, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { noteApi } from "@/entities/note";
import type { NoteRef } from "@/entities/note";
import { getErrorMessage } from "@/shared/api/http";
import { Button } from "@/shared/ui/button";
import { appendWikiLink } from "../lib/appendWikiLink";

const LINK_NOTE_KEY = ["link-note"];

type LinkNoteButtonProps = {
  noteId: number;
  // заметка, ссылку на которую дописываем
  target: NoteRef;
};

export const LinkNoteButton = ({ noteId, target }: LinkNoteButtonProps) => {
  const queryClient = useQueryClient();
  // Две связи подряд меняют один и тот же текст: пока сохраняется одна, остальные кнопки ждут,
  // иначе вторая запишет текст без первой ссылки
  const isLinking = useIsMutating({ mutationKey: LINK_NOTE_KEY }) > 0;

  const { mutate, isPending } = useMutation({
    mutationKey: LINK_NOTE_KEY,
    // Текст берём свежий с сервера, а не из кэша: его могли изменить в другой вкладке
    mutationFn: async () => {
      const note = await noteApi.get(noteId);

      return noteApi.update(noteId, {
        title: note.title,
        body: appendWikiLink(note.body, target.title),
      });
    },
    // Связь меняет заметку, граф и список похожих, поэтому сбрасываем весь кэш, как при сохранении
    onSuccess: async () => {
      await queryClient.invalidateQueries();
      toast.success(`Связано с «${target.title}»`);
    },
    onError: (err) => toast.error(getErrorMessage(err)),
  });

  return (
    <Button
      type="button"
      variant="outline"
      size="sm"
      onClick={() => mutate()}
      disabled={isLinking}
      aria-label={`Связать с заметкой «${target.title}»`}
    >
      {isPending ? <Loader2 aria-hidden className="animate-spin" /> : <Link2 aria-hidden />}
      Связать
    </Button>
  );
};
