// Условный адрес приложения: важен не он сам, а то, что разбор пути от него не уходит
const BASE = "http://noda.invalid";

// Куда вернуть после входа. Разрешаем только пути внутри приложения, иначе
// /login?next=... уводил бы на чужой сайт (open redirect).
// Разбираем строку тем же парсером URL, что и браузер: он выкидывает табы и
// переводы строк и читает "\" как "/", так что "/\t/evil.com" для него "//evil.com".
// Проверять такие случаи руками ненадёжно, поэтому сравниваем origin после разбора
export const safeNext = (raw: string | null): string => {
  if (!raw?.startsWith("/")) return "/";

  // new URL, а не URL.parse: тот есть только с Safari 18, а Next 16 поддерживает Safari 16.4
  let url: URL;
  try {
    url = new URL(raw, BASE);
  } catch {
    // Например "/\t/[": после чистки это "//[" с битым адресом сайта
    return "/";
  }

  if (url.origin !== BASE) return "/";

  return url.pathname + url.search + url.hash;
};
