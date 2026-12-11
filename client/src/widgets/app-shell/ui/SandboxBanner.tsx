"use client";

import Link from "next/link";
import { useMe } from "@/entities/session";
import { useNow } from "@/shared/lib/useNow";
import { hoursLeft } from "../lib/hoursLeft";

// Плашка видна только в песочнице: у обычного пользователя expiresAt равен null
export const SandboxBanner = () => {
  const { data: me } = useMe();
  // Хуки до раннего return: порядок вызова хуков не должен зависеть от данных
  const now = useNow(60_000);

  if (!me?.expiresAt) return null;

  return (
    <div
      role="status"
      className="flex shrink-0 flex-wrap items-center justify-center gap-x-2 gap-y-0.5 border-b border-sidebar-border bg-sidebar-accent px-3 py-1.5 text-center text-xs text-sidebar-accent-foreground"
    >
      <span>Демо: данные удалятся через {hoursLeft(me.expiresAt, now)} ч.</span>
      <Link
        href="/register"
        className="font-medium text-link underline underline-offset-4 outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
      >
        Зарегистрироваться
      </Link>
    </div>
  );
};
