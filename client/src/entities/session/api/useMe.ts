"use client";

import { useQuery } from "@tanstack/react-query";
import { authApi } from "./authApi";

export const sessionKeys = { me: ["me"] as const };

export const useMe = () =>
  useQuery({
    queryKey: sessionKeys.me,
    queryFn: authApi.me,
    // пользователь не меняется, пока не выйдет; после выхода кэш очищается целиком
    staleTime: Infinity,
  });
