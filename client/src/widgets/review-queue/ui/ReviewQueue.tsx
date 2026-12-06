"use client";

import Link from "next/link";
import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { CheckCircle2, XCircle } from "lucide-react";
import { PASS_SCORE, useReviewToday } from "@/entities/card";
import type { AnswerResult, ReviewCard } from "@/entities/card";
import { AnswerCardForm } from "@/features/review-card";
import { cn } from "@/shared/lib/utils";
import { formatDueIn } from "@/shared/lib/formatDue";
import { Button } from "@/shared/ui/button";
import { LoadError } from "@/shared/ui/LoadError";
import { Skeleton } from "@/shared/ui/skeleton";

type Checked = { card: ReviewCard; result: AnswerResult };

const ResultPanel = ({ card, result }: Checked) => {
  const isPassed = result.score >= PASS_SCORE;
  const Icon = isPassed ? CheckCircle2 : XCircle;

  return (
    <div className="flex flex-col gap-5" aria-live="polite">
      <div>
        <p
          className={cn(
            "flex items-center gap-2 text-lg font-semibold",
            isPassed ? "text-success" : "text-destructive",
          )}
        >
          <Icon aria-hidden className="size-5" />
          <span className="tabular-nums">Оценка {result.score} из 5</span>
        </p>
        <p className="mt-1 text-sm text-muted-foreground">
          Следующее повторение {formatDueIn(result.nextDueAt)}
        </p>
      </div>

      <p>{result.feedback}</p>

      <div className="border-l-2 border-input pl-4">
        <p className="text-sm text-muted-foreground">Эталонный ответ на «{card.question}»</p>
        <p className="mt-1">{result.correctAnswer}</p>
      </div>
    </div>
  );
};

// Прогресс сессии: по отрезку на карточку, отвеченные закрашены акцентом
const Progress = ({
  answered,
  position,
  total,
}: {
  answered: number;
  position: number;
  total: number;
}) => (
  <div className="flex items-center gap-3">
    <div aria-hidden className="flex flex-1 gap-1">
      {Array.from({ length: total }, (_, index) => (
        <span
          key={index}
          className={cn("h-1 flex-1 rounded-full", index < answered ? "bg-primary" : "bg-input")}
        />
      ))}
    </div>
    <p className="shrink-0 text-sm text-muted-foreground tabular-nums">
      Карточка {position} из {total}
    </p>
  </div>
);

export const ReviewQueue = () => {
  const queryClient = useQueryClient();
  const { data: cards, isPending, isError } = useReviewToday();
  // Сессия повторения: после ответа карточка уходит из выдачи сервера,
  // поэтому пройденные запоминаем здесь, а не полагаемся на перезапрос
  const [doneIds, setDoneIds] = useState<number[]>([]);
  const [checked, setChecked] = useState<Checked | null>(null);

  if (isPending) return <Skeleton className="h-64 w-full" />;

  if (isError) return <LoadError what="карточки" />;

  const current = cards.find((card) => !doneIds.includes(card.id));
  const total = doneIds.length + cards.filter((card) => !doneIds.includes(card.id)).length;

  const next = () => {
    if (!checked) return;
    setDoneIds((ids) => [...ids, checked.card.id]);
    setChecked(null);
    void queryClient.invalidateQueries();
  };

  if (!checked && !current) {
    return (
      <div className="flex flex-col items-start gap-2">
        <h2 className="text-lg font-medium">
          {doneIds.length > 0 ? "На сегодня всё" : "Повторять пока нечего"}
        </h2>
        <p className="text-muted-foreground">
          {doneIds.length > 0
            ? `Пройдено карточек: ${doneIds.length}. Остальные вернутся по расписанию.`
            : "Откройте заметку и нажмите «Сгенерировать вопросы», чтобы появились карточки."}
        </p>
        <Link
          href="/"
          className="mt-2 text-link underline underline-offset-4 outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
        >
          На главную
        </Link>
      </div>
    );
  }

  const card = checked?.card ?? current;
  if (!card) return null;

  return (
    <article className="flex flex-col gap-6">
      <Progress
        answered={doneIds.length + (checked ? 1 : 0)}
        position={Math.min(doneIds.length + 1, total)}
        total={total}
      />

      <header className="flex flex-col gap-2">
        <p className="text-sm text-muted-foreground">
          Из заметки{" "}
          <Link href={`/notes/${card.noteId}`} className="marker-link">
            {card.noteTitle}
          </Link>
        </p>
        <h2 className="text-xl leading-snug font-medium">{card.question}</h2>
      </header>

      {checked ? (
        <>
          <ResultPanel card={checked.card} result={checked.result} />
          <div>
            <Button type="button" onClick={next} autoFocus>
              Дальше
            </Button>
          </div>
        </>
      ) : (
        // key: для каждой карточки форма создаётся заново и поле ответа очищается
        <AnswerCardForm
          key={card.id}
          cardId={card.id}
          onAnswered={(result) => setChecked({ card, result })}
        />
      )}
    </article>
  );
};
