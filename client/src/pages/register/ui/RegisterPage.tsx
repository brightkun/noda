"use client";

import { RegisterForm } from "@/features/auth";

export const RegisterPage = () => (
  <div className="flex flex-col gap-8">
    <header>
      <p className="font-semibold tracking-tight">Noda</p>
      <h1 className="mt-8 text-2xl font-semibold tracking-tight">Регистрация</h1>
      <p className="mt-1 text-sm text-muted-foreground">
        Заметки и карточки видны только вам
      </p>
    </header>
    <RegisterForm />
  </div>
);
