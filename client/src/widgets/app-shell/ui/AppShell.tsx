"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { ReactNode, useEffect, useRef, useState } from "react";
import { Menu, X } from "lucide-react";
import { Button } from "@/shared/ui/button";
import { SandboxBanner } from "./SandboxBanner";
import { Sidebar } from "./Sidebar";
import { StatusBar } from "./StatusBar";

export const AppShell = ({ children }: { children: ReactNode }) => {
  const pathname = usePathname();
  // Меню на телефоне открыто, пока мы на той странице, где его открыли:
  // переход по ссылке закрывает его сам, без useEffect на смену адреса
  const [menuOpenedAt, setMenuOpenedAt] = useState<string | null>(null);
  const isMenuOpen = menuOpenedAt === pathname;
  const menuButtonRef = useRef<HTMLButtonElement>(null);

  // Esc закрывает меню и возвращает фокус на кнопку: иначе фокус остался бы
  // внутри скрытой панели. Подписка на клавиатуру — внешнее событие, тут useEffect к месту
  useEffect(() => {
    if (!isMenuOpen) return;

    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      setMenuOpenedAt(null);
      menuButtonRef.current?.focus();
    };

    document.addEventListener("keydown", closeOnEscape);
    return () => document.removeEventListener("keydown", closeOnEscape);
  }, [isMenuOpen]);

  return (
    <div className="flex h-full flex-col">
      <header className="flex h-11 shrink-0 items-center justify-between border-b border-sidebar-border bg-sidebar px-3 md:hidden">
        <Link
          href="/"
          className="rounded-sm font-semibold tracking-tight outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
        >
          Noda
        </Link>
        <Button
          ref={menuButtonRef}
          type="button"
          variant="ghost"
          size="icon"
          aria-expanded={isMenuOpen}
          aria-controls="app-sidebar"
          aria-label={isMenuOpen ? "Закрыть меню" : "Открыть меню"}
          onClick={() => setMenuOpenedAt(isMenuOpen ? null : pathname)}
        >
          {isMenuOpen ? <X aria-hidden /> : <Menu aria-hidden />}
        </Button>
      </header>

      {/* Под шапкой телефона: открытое меню (fixed top-11) накрывает плашку, а не кнопку меню */}
      <SandboxBanner />

      <div className="flex min-h-0 flex-1">
        <Sidebar isOpen={isMenuOpen} />
        {/* wrap-break-word переносит слово длиннее строки (URL, имя переменной в ответе AI),
            иначе на телефоне main прокручивается вбок. Наследуется; код в pre не трогает */}
        <main className="min-w-0 flex-1 overflow-y-auto wrap-break-word">{children}</main>
      </div>

      <StatusBar />
    </div>
  );
};
