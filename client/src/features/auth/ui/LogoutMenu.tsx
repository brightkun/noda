"use client";

import { useRouter } from "next/navigation";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { LogOut, MonitorSmartphone } from "lucide-react";
import { toast } from "sonner";
import { authApi } from "@/entities/session";
import { getErrorMessage } from "@/shared/api/http";
import { Button } from "@/shared/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/shared/ui/dropdown-menu";

export const LogoutMenu = ({ className }: { className?: string }) => {
  const router = useRouter();
  const queryClient = useQueryClient();

  const leave = () => {
    queryClient.clear();
    router.replace("/login");
  };

  const logout = useMutation({
    mutationFn: authApi.logout,
    // даже если сервер не ответил, локально данные пользователя убираем
    onSettled: leave,
  });

  const logoutAll = useMutation({
    mutationFn: authApi.logoutAll,
    onSuccess: leave,
    // Здесь остаёмся на странице: другие устройства ещё не вышли, и это надо увидеть
    onError: (err) => toast.error(getErrorMessage(err)),
  });

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        disabled={logout.isPending || logoutAll.isPending}
        render={
          <Button
            type="button"
            variant="ghost"
            size="icon"
            aria-label="Выход"
            title="Выход"
            className={className}
          />
        }
      >
        <LogOut aria-hidden />
      </DropdownMenuTrigger>
      <DropdownMenuContent side="top">
        <DropdownMenuItem onClick={() => logout.mutate()}>
          <LogOut aria-hidden />
          Выйти
        </DropdownMenuItem>
        <DropdownMenuItem onClick={() => logoutAll.mutate()}>
          <MonitorSmartphone aria-hidden />
          Выйти на всех устройствах
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
};
