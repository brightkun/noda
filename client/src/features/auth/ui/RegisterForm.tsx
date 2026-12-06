"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import axios from "axios";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { authApi } from "@/entities/session";
import { getErrorMessage } from "@/shared/api/http";
import { Button } from "@/shared/ui/button";
import { registerSchema, RegisterValues } from "../model/authSchemas";
import { AuthField } from "./AuthField";

export const RegisterForm = () => {
  const router = useRouter();
  const queryClient = useQueryClient();

  const {
    register,
    handleSubmit,
    setError,
    formState: { errors },
  } = useForm<RegisterValues>({
    resolver: zodResolver(registerSchema),
    defaultValues: { email: "", password: "", confirmPassword: "" },
  });

  const { mutate, isPending } = useMutation({
    // confirmPassword нужен только для проверки в форме, на сервер не уходит
    mutationFn: ({ email, password }: RegisterValues) =>
      authApi.register({ email, password }),
    onSuccess: () => {
      queryClient.clear();
      router.replace("/");
    },
    onError: (err) => {
      if (axios.isAxiosError(err) && err.response?.status === 409) {
        setError("email", { message: getErrorMessage(err) });
        return;
      }
      setError("root", { message: getErrorMessage(err) });
    },
  });

  return (
    <form onSubmit={handleSubmit((values) => mutate(values))} className="flex flex-col gap-4">
      <AuthField
        id="register-email"
        label="Email"
        type="email"
        autoComplete="email"
        autoFocus
        error={errors.email?.message}
        {...register("email")}
      />
      <AuthField
        id="register-password"
        label="Пароль"
        type="password"
        autoComplete="new-password"
        error={errors.password?.message}
        {...register("password")}
      />
      <AuthField
        id="register-confirm"
        label="Повторите пароль"
        type="password"
        autoComplete="new-password"
        error={errors.confirmPassword?.message}
        {...register("confirmPassword")}
      />

      {errors.root && (
        <p role="alert" className="text-sm text-destructive">
          {errors.root.message}
        </p>
      )}

      <Button type="submit" size="lg" className="h-10" disabled={isPending}>
        {isPending ? "Создаю аккаунт…" : "Зарегистрироваться"}
      </Button>

      <p className="text-sm text-muted-foreground">
        Уже есть аккаунт?{" "}
        <Link href="/login" className="text-link underline underline-offset-4 outline-none focus-visible:ring-3 focus-visible:ring-ring/50">
          Войти
        </Link>
      </p>
    </form>
  );
};
