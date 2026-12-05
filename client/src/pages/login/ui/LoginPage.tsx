"use client";

import { LoginForm } from "@/features/auth";

export const LoginPage = () => (
  <div className="flex flex-col gap-8">
    <header className="text-center">
      <p className="text-lg font-semibold tracking-tight text-primary">Noda</p>
      <h1 className="mt-3 text-2xl font-semibold tracking-tight">Вход</h1>
      <p className="mt-1 text-sm text-muted-foreground">
        Заметки, граф связей и повторение с AI
      </p>
    </header>
    <div className="rounded-xl border bg-card p-6">
      <LoginForm />
    </div>
  </div>
);
