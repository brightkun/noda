"use client";

import { useRouter } from "next/navigation";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { LogOut } from "lucide-react";
import { authApi } from "@/entities/session";
import { Button } from "@/shared/ui/button";

export const LogoutButton = ({ className }: { className?: string }) => {
  const router = useRouter();
  const queryClient = useQueryClient();

  const { mutate, isPending } = useMutation({
    mutationFn: authApi.logout,
    // даже если сервер не ответил, локально данные пользователя убираем
    onSettled: () => {
      queryClient.clear();
      router.replace("/login");
    },
  });

  return (
    <Button
      type="button"
      variant="ghost"
      size="icon"
      aria-label="Выйти"
      title="Выйти"
      className={className}
      onClick={() => mutate()}
      disabled={isPending}
    >
      <LogOut aria-hidden />
    </Button>
  );
};
