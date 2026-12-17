"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { NoteRef } from "@/entities/note";
import { streamAsk } from "../api/streamAsk";

// searching — ищем заметки, answering — текст идёт, done и error — конец
export type AskStatus = "idle" | "searching" | "answering" | "done" | "error";

type AskState = {
  status: AskStatus;
  sources: NoteRef[];
  answer: string;
  error: string | null;
};

const INITIAL_STATE: AskState = { status: "idle", sources: [], answer: "", error: null };

// Состояние одного вопроса. React Query здесь не подходит: ответ не один,
// а растёт по кускам, и кэшировать его незачем — каждый вопрос задаётся заново
export const useAskNotes = () => {
  const [state, setState] = useState<AskState>(INITIAL_STATE);
  const controllerRef = useRef<AbortController | null>(null);

  // Ушли со страницы — обрываем ответ, сервер отменит запрос к ИИ
  useEffect(() => () => controllerRef.current?.abort(), []);

  const ask = useCallback(async (question: string) => {
    // Новый вопрос обрывает старый ответ, иначе куски двух ответов перемешаются
    controllerRef.current?.abort();
    const controller = new AbortController();
    controllerRef.current = controller;

    setState({ ...INITIAL_STATE, status: "searching" });

    try {
      await streamAsk(question, controller.signal, (event) => {
        switch (event.type) {
          case "sources":
            setState((prev) => ({ ...prev, status: "answering", sources: event.sources }));
            break;
          case "delta":
            setState((prev) => ({ ...prev, answer: prev.answer + event.text }));
            break;
          case "done":
            setState((prev) => ({ ...prev, status: "done" }));
            break;
          case "error":
            setState((prev) => ({ ...prev, status: "error", error: event.message }));
            break;
        }
      });
    } catch (err) {
      // Оборвали сами (новый вопрос или уход со страницы): показывать нечего
      if (controller.signal.aborted) return;

      setState((prev) => ({
        ...prev,
        status: "error",
        error: err instanceof Error ? err.message : "Неизвестная ошибка",
      }));
    }
  }, []);

  return { ...state, ask };
};
