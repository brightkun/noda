"use client";

import { useRouter } from "next/navigation";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { authApi } from "@/entities/session";
import { getErrorMessage } from "@/shared/api/http";
import { Button } from "@/shared/ui/button";

// Вход без регистрации: сервер создаёт песочницу на сутки и ставит куку сессии
export const DemoLoginButton = () => {
  const router = useRouter();
  const queryClient = useQueryClient();

  const { mutate, isPending, error } = useMutation({
    mutationFn: authApi.demo,
    onSuccess: () => {
      // данные прошлого пользователя не должны мелькнуть в песочнице
      queryClient.clear();
      router.replace("/");
    },
  });

  return (
    <div className="flex flex-col gap-2">
      <Button
        type="button"
        variant="outline"
        size="lg"
        className="h-10"
        disabled={isPending}
        onClick={() => mutate()}
      >
        {isPending ? "Готовлю демо…" : "Попробовать без регистрации"}
      </Button>

      {/* 429 (лимит песочниц с одного IP) и сбой сервера */}
      {error ? (
        <p role="alert" className="text-sm text-destructive">
          {getErrorMessage(error)}
        </p>
      ) : (
        <p className="text-xs text-muted-foreground">
          Временный аккаунт с заметками-примерами, удалится через 24 часа
        </p>
      )}
    </div>
  );
};
