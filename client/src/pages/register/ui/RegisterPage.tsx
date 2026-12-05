"use client";

import { RegisterForm } from "@/features/auth";

export const RegisterPage = () => (
  <div className="flex flex-col gap-8">
    <header className="text-center">
      <p className="text-lg font-semibold tracking-tight text-primary">Noda</p>
      <h1 className="mt-3 text-2xl font-semibold tracking-tight">Регистрация</h1>
      <p className="mt-1 text-sm text-muted-foreground">
        У каждого ученика свои заметки и карточки
      </p>
    </header>
    <div className="rounded-xl border bg-card p-6">
      <RegisterForm />
    </div>
  </div>
);
