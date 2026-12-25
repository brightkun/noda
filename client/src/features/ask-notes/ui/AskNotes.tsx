"use client";

import Link from "next/link";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Loader2 } from "lucide-react";
import { NoteMarkdown } from "@/entities/note";
import { Button, buttonVariants } from "@/shared/ui/button";
import { Textarea } from "@/shared/ui/textarea";
import { askFormSchema, AskFormValues } from "../model/askFormSchema";
import { useAskNotes } from "../model/useAskNotes";

export const AskNotes = () => {
  const { status, sources, answer, error, ask } = useAskNotes();
  const isBusy = status === "searching" || status === "answering";

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<AskFormValues>({
    resolver: zodResolver(askFormSchema),
    defaultValues: { question: "" },
  });

  const onSubmit = handleSubmit((values) => void ask(values.question));

  return (
    <div className="flex flex-col gap-8">
      <form onSubmit={onSubmit} className="flex flex-col gap-3">
        <div className="flex flex-col gap-1.5">
          <label htmlFor="ask-question" className="text-sm font-medium">
            Вопрос
          </label>
          <Textarea
            id="ask-question"
            rows={3}
            autoFocus
            aria-invalid={!!errors.question}
            aria-describedby={errors.question ? "ask-question-error" : undefined}
            placeholder="Например: зачем нужен useEffect? Ctrl+Enter отправляет."
            onKeyDown={(event) => {
              if (event.key === "Enter" && (event.ctrlKey || event.metaKey)) {
                event.preventDefault();
                void onSubmit();
              }
            }}
            {...register("question")}
          />
          {errors.question && (
            <p id="ask-question-error" role="alert" className="text-sm text-destructive">
              {errors.question.message}
            </p>
          )}
        </div>

        <div>
          <Button type="submit" disabled={isBusy}>
            {isBusy && <Loader2 aria-hidden className="animate-spin" />}
            {isBusy ? "ИИ отвечает…" : "Спросить"}
          </Button>
        </div>
      </form>

      {status !== "idle" && (
        <section
          aria-labelledby="ask-answer-title"
          aria-busy={isBusy}
          className="flex flex-col gap-5 border-t pt-6"
        >
          <h2 id="ask-answer-title" className="text-sm font-medium text-muted-foreground">
            Ответ
          </h2>

          {status === "searching" && (
            <p className="flex items-center gap-2 text-sm text-muted-foreground">
              <Loader2 aria-hidden className="size-4 animate-spin" />
              Ищу в заметках…
            </p>
          )}

          {/* Ссылки [[Название]] в ответе ведут на заметки-источники */}
          {answer && <NoteMarkdown body={answer} links={sources} withoutImages />}

          {status === "error" && (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          )}

          {sources.length > 0 && (
            <div>
              <h3 className="mb-2 text-sm font-medium text-muted-foreground">
                Искал ответ в заметках
              </h3>
              <ul className="flex flex-wrap gap-x-5 gap-y-2">
                {sources.map((source) => (
                  <li key={source.id}>
                    <Link href={`/notes/${source.id}`} className="marker-link">
                      {source.title}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {status === "done" && sources.length === 0 && (
            <div>
              <Link href="/notes/new" className={buttonVariants({ variant: "outline", size: "sm" })}>
                Создать заметку
              </Link>
            </div>
          )}
        </section>
      )}
    </div>
  );
};
