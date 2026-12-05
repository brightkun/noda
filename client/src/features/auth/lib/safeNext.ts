// Куда вернуть после входа. Разрешаем только пути внутри приложения:
// "//evil.com" и "/\evil.com" браузер воспринял бы как другой сайт (open redirect)
export const safeNext = (raw: string | null): string => {
  if (!raw || !raw.startsWith("/") || raw.startsWith("//") || raw.startsWith("/\\")) {
    return "/";
  }

  return raw;
};
