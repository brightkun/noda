"use client";

import Link from "next/link";
import { useReviewToday } from "@/entities/card";
import { TagList, useNotes } from "@/entities/note";
import { plural } from "@/shared/lib/plural";
import { cn } from "@/shared/lib/utils";
import { buttonVariants } from "@/shared/ui/button";
import { LoadError } from "@/shared/ui/LoadError";
import { Skeleton } from "@/shared/ui/skeleton";

const RECENT_COUNT = 8;

const TodayReview = () => {
  const { data: cards, isPending, isError } = useReviewToday();

  if (isPending) return <Skeleton className="mt-3 h-5 w-72" />;

  // без данных нельзя честно сказать «карточек нет», поэтому показываем ошибку
  if (isError) return <LoadError what="карточки" className="mt-3" />;

  if (cards.length === 0) {
    return (
      <p className="mt-2 text-muted-foreground">
        Карточек на сегодня нет. Откройте заметку и нажмите «Сгенерировать вопросы».
      </p>
    );
  }

  return (
    <>
      <p className="mt-2 text-muted-foreground">
        {cards.length}{" "}
        {plural(cards.length, ["карточка ждёт", "карточки ждут", "карточек ждут"])} ответа.
        ИИ проверит ответы по тексту заметок.
      </p>
      <Link href="/review" className={cn(buttonVariants({ size: "lg" }), "mt-5 px-4")}>
        Начать повторение
      </Link>
    </>
  );
};

const RecentNotes = () => {
  const { data: notes, isPending, isError } = useNotes();

  if (isPending) {
    return (
      <div className="mt-3 flex flex-col gap-2">
        {Array.from({ length: 4 }, (_, index) => (
          <Skeleton key={index} className="h-8 w-full" />
        ))}
      </div>
    );
  }

  if (isError) return <LoadError what="заметки" className="mt-3" />;

  if (notes.length === 0) {
    return (
      <p className="mt-3 text-muted-foreground">
        Заметок пока нет.{" "}
        <Link
          href="/notes/new"
          className="text-link underline underline-offset-4 outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
        >
          Создайте первую
        </Link>
        .
      </p>
    );
  }

  return (
    <ul className="-mx-2 mt-2 flex flex-col">
      {notes.slice(0, RECENT_COUNT).map((note) => (
        <li key={note.id}>
          <Link
            href={`/notes/${note.id}`}
            className="flex min-h-10 items-center justify-between gap-4 rounded-md px-2 py-1.5 transition-colors outline-none hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50"
          >
            <span className="truncate">{note.title}</span>
            <TagList tags={note.tags} className="hidden shrink-0 flex-nowrap sm:flex" />
          </Link>
        </li>
      ))}
    </ul>
  );
};

// Главная отвечает на вопрос «что делать сегодня»: повторить карточки
// или вернуться к недавним заметкам. Размер базы виден в строке состояния
export const HomePage = () => (
  <div className="mx-auto flex max-w-2xl flex-col gap-14 px-6 py-10 md:px-10 md:py-14">
    <section aria-labelledby="today-title">
      <h1 id="today-title" className="text-2xl font-semibold tracking-tight">
        Сегодня
      </h1>
      <TodayReview />
    </section>

    <section aria-labelledby="recent-title">
      <h2 id="recent-title" className="text-sm font-medium text-muted-foreground">
        Недавние заметки
      </h2>
      <RecentNotes />
    </section>
  </div>
);
