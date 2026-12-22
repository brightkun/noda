"use client";

import { useQuery } from "@tanstack/react-query";
import { noteApi } from "./noteApi";

const SIMILAR_POLL_MS = 1500;

// Префикс ["notes"] нужен, чтобы одной инвалидацией сбросить и список, и карточки
export const noteKeys = {
  all: ["notes"] as const,
  detail: (id: number) => ["notes", id] as const,
  // под detail(id): сброс заметки сбрасывает и её похожие
  similar: (id: number) => ["notes", id, "similar"] as const,
};

export const useNotes = () =>
  useQuery({ queryKey: noteKeys.all, queryFn: noteApi.list });

export const useNote = (id: number) =>
  useQuery({
    queryKey: noteKeys.detail(id),
    queryFn: () => noteApi.get(id),
    enabled: Number.isInteger(id) && id > 0,
  });

export const useSimilarNotes = (id: number) =>
  useQuery({
    queryKey: noteKeys.similar(id),
    queryFn: () => noteApi.similar(id),
    enabled: Number.isInteger(id) && id > 0,
    // После сохранения сервер досчитывает заметку в фоне: спрашиваем, пока не закончит
    refetchInterval: (query) =>
      query.state.data?.status === "pending" ? SIMILAR_POLL_MS : false,
  });
