"use client";

import { NoteForm } from "@/features/save-note";

export const NewNotePage = () => (
  <div className="mx-auto flex max-w-2xl flex-col gap-8 px-6 py-10 md:px-10 md:py-14">
    <h1 className="text-2xl font-semibold tracking-tight">Новая заметка</h1>
    <NoteForm />
  </div>
);
