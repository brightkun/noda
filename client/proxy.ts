import { NextRequest, NextResponse } from "next/server";

const SESSION_COOKIE = "noda_session";
const PUBLIC_PATHS = ["/login", "/register"];

// Оптимистичная проверка: есть ли кука сессии. Жива ли сама сессия, здесь не проверяем:
// это делает Express на каждом запросе к API (requireAuth).
export function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl;
  const isPublic = PUBLIC_PATHS.includes(pathname);

  if (isPublic || request.cookies.has(SESSION_COOKIE)) {
    return NextResponse.next();
  }

  const loginUrl = new URL("/login", request.url);
  loginUrl.searchParams.set("next", pathname + search);

  return NextResponse.redirect(loginUrl);
}

export const config = {
  // api проксируется на Express и проверяется там; статику и картинки не трогаем
  matcher: ["/((?!api|_next/static|_next/image|favicon.ico).*)"],
};
