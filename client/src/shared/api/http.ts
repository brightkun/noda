import axios from "axios";

// Next проксирует /api/* на Express (rewrites в next.config.ts)
export const http = axios.create({ baseURL: "/api" });

// Сессия кончилась: на вход с возвратом на текущую страницу.
// Вызывается вне React, useRouter здесь недоступен. Полная перезагрузка
// к тому же сбрасывает кэш React Query с данными прошлой сессии
export const redirectToLogin = () => {
  const next = window.location.pathname + window.location.search;
  // eslint-disable-next-line @next/next/no-location-assign-relative-destination
  window.location.assign(`/login?next=${encodeURIComponent(next)}`);
};

// Сессия кончилась или кука невалидна: отправляем на вход.
// Запросы /auth/* не трогаем: там 401 значит «неверный пароль», это показывает форма
http.interceptors.response.use(undefined, (error: unknown) => {
  if (
    typeof window !== "undefined" &&
    axios.isAxiosError(error) &&
    error.response?.status === 401 &&
    !error.config?.url?.startsWith("/auth/")
  ) {
    redirectToLogin();
  }

  return Promise.reject(error);
});

// В catch ошибка приходит как unknown, поэтому сначала сужаем тип.
// Без message от Express (сервер выключен, прокси Next ответил 500, нет сети)
// показываем общий текст: «Request failed with status code 500» пользователю ничего не скажет
export const getErrorMessage = (err: unknown): string => {
  if (axios.isAxiosError<{ message?: string }>(err)) {
    return (
      err.response?.data?.message ??
      "Сервер не отвечает. Попробуйте ещё раз чуть позже."
    );
  }

  return err instanceof Error ? err.message : "Неизвестная ошибка";
};
