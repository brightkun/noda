"use client";

import { ReviewQueue } from "@/widgets/review-queue";

export const ReviewPage = () => (
  <div className="mx-auto flex max-w-2xl flex-col gap-8 px-6 py-10 md:px-10 md:py-14">
    <header>
      <h1 className="text-2xl font-semibold tracking-tight">Повторение</h1>
      <p className="mt-2 text-muted-foreground">
        Ответьте своими словами, ИИ сверит ответ с текстом заметки.
      </p>
    </header>
    <ReviewQueue />
  </div>
);
