"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { authApi } from "@/entities/session";
import { getErrorMessage } from "@/shared/api/http";
import { Button } from "@/shared/ui/button";
import { loginSchema, LoginValues } from "../model/authSchemas";
import { safeNext } from "../lib/safeNext";
import { AuthField } from "./AuthField";

export const LoginForm = () => {
  const router = useRouter();
  const queryClient = useQueryClient();

  const {
    register,
    handleSubmit,
    setError,
    formState: { errors },
  } = useForm<LoginValues>({
    resolver: zodResolver(loginSchema),
    defaultValues: { email: "", password: "" },
  });

  const { mutate, isPending } = useMutation({
    mutationFn: authApi.login,
    onSuccess: () => {
      // данные прошлого пользователя не должны мелькнуть у нового
      queryClient.clear();
      router.replace(safeNext(new URLSearchParams(window.location.search).get("next")));
    },
    // 401 (неверная пара) и 429 (лимит попыток) показываем над кнопкой
    onError: (err) => setError("root", { message: getErrorMessage(err) }),
  });

  return (
    <form onSubmit={handleSubmit((values) => mutate(values))} className="flex flex-col gap-4">
      <AuthField
        id="login-email"
        label="Email"
        type="email"
        autoComplete="email"
        autoFocus
        error={errors.email?.message}
        {...register("email")}
      />
      <AuthField
        id="login-password"
        label="Пароль"
        type="password"
        autoComplete="current-password"
        error={errors.password?.message}
        {...register("password")}
      />

      {errors.root && (
        <p role="alert" className="text-sm text-destructive">
          {errors.root.message}
        </p>
      )}

      <Button type="submit" size="lg" className="h-10" disabled={isPending}>
        {isPending ? "Вхожу…" : "Войти"}
      </Button>

      <p className="text-sm text-muted-foreground">
        Нет аккаунта?{" "}
        <Link href="/register" className="text-link underline underline-offset-4 outline-none focus-visible:ring-3 focus-visible:ring-ring/50">
          Зарегистрироваться
        </Link>
      </p>
    </form>
  );
};
