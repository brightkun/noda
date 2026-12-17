"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Home, MessageCircleQuestionMark, Network, Plus, Repeat } from "lucide-react";
import { useReviewToday } from "@/entities/card";
import { NoteSearchInput, TagFilter } from "@/features/filter-notes";
import { cn } from "@/shared/lib/utils";
import { buttonVariants } from "@/shared/ui/button";
import { sidebarRowClass } from "../lib/sidebarRowClass";
import { NoteList } from "./NoteList";

const NAV_ITEMS = [
  { href: "/", label: "Главная", icon: Home },
  { href: "/review", label: "Повторение", icon: Repeat },
  { href: "/graph", label: "Граф", icon: Network },
  { href: "/ask", label: "Спросить", icon: MessageCircleQuestionMark },
] as const;

export const Sidebar = ({ isOpen }: { isOpen: boolean }) => {
  const pathname = usePathname();
  const { data: dueCards } = useReviewToday();
  const dueCount = dueCards?.length ?? 0;

  return (
    <aside
      id="app-sidebar"
      className={cn(
        "w-full flex-col bg-sidebar text-sidebar-foreground md:static md:flex md:w-64 md:shrink-0 md:border-r md:border-sidebar-border",
        // на телефоне панель открывается поверх страницы под верхней строкой
        isOpen ? "fixed inset-x-0 top-11 bottom-0 z-40 flex" : "hidden",
      )}
    >
      <div className="hidden h-11 shrink-0 items-center border-b border-sidebar-border px-4 md:flex">
        <Link
          href="/"
          className="rounded-sm font-semibold tracking-tight outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
        >
          Noda
        </Link>
      </div>

      <nav aria-label="Разделы" className="p-2">
        <ul className="flex flex-col gap-px">
          {NAV_ITEMS.map(({ href, label, icon: Icon }) => {
            const isActive = pathname === href;

            return (
              <li key={href}>
                <Link
                  href={href}
                  aria-current={isActive ? "page" : undefined}
                  className={sidebarRowClass(isActive)}
                >
                  <Icon aria-hidden className="size-4" />
                  {label}
                  {href === "/review" && dueCount > 0 && (
                    <span className="ml-auto text-xs font-medium text-link tabular-nums">
                      {dueCount}
                      <span className="sr-only"> к повторению</span>
                    </span>
                  )}
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>

      <div className="flex flex-col gap-2 px-3 pb-3">
        <NoteSearchInput />
        <TagFilter />
      </div>

      <section
        aria-labelledby="sidebar-notes-title"
        className="flex min-h-0 flex-1 flex-col border-t border-sidebar-border"
      >
        <div className="flex h-10 shrink-0 items-center justify-between pr-2 pl-4">
          <h2 id="sidebar-notes-title" className="text-xs font-medium text-muted-foreground">
            Заметки
          </h2>
          <Link
            href="/notes/new"
            className={cn(buttonVariants({ variant: "ghost", size: "xs" }), "text-muted-foreground")}
          >
            <Plus aria-hidden />
            Новая
          </Link>
        </div>
        <NoteList />
      </section>
    </aside>
  );
};
