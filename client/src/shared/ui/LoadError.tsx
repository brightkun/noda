"use client";

import { useIsFetching, useQueryClient } from "@tanstack/react-query";
import { RotateCw } from "lucide-react";
import { cn } from "@/shared/lib/utils";
import { Button } from "./button";

type LoadErrorProps = {
  // что не загрузилось, в винительном падеже: «заметки», «граф»
  what: string;
  className?: string;
};

// Если сервер лежал, упал не один запрос, а все на экране (заметки, теги, граф,
// сайдбар). Поэтому «Повторить» перезапрашивает все активные запросы с ошибкой,
// а не только свой: иначе часть экрана так и останется пустой
export const LoadError = ({ what, className }: LoadErrorProps) => {
  const queryClient = useQueryClient();
  const isFetching = useIsFetching() > 0;

  // void: промис не ждём, результат придёт через сами запросы
  const retry = () =>
    void queryClient.refetchQueries({
      type: "active",
      predicate: (query) => query.state.status === "error",
    });

  return (
    <div role="alert" className={cn("flex flex-col items-start gap-3", className)}>
      <p className="text-sm text-destructive">Не удалось загрузить {what}.</p>
      <Button variant="outline" size="sm" onClick={retry} disabled={isFetching}>
        <RotateCw aria-hidden className={cn(isFetching && "animate-spin")} />
        Повторить
      </Button>
    </div>
  );
};
