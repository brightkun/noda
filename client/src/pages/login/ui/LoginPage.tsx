"use client";

import { DemoLoginButton, LoginForm } from "@/features/auth";

export const LoginPage = () => (
  <div className="flex flex-col gap-8">
    <header>
      <p className="font-semibold tracking-tight">Noda</p>
      <h1 className="mt-8 text-2xl font-semibold tracking-tight">Вход</h1>
      <p className="mt-1 text-sm text-muted-foreground">
        Заметки со связями и повторение по карточкам с проверкой ИИ
      </p>
    </header>
    <LoginForm />
    <div className="border-t pt-6">
      <DemoLoginButton />
    </div>
  </div>
);
