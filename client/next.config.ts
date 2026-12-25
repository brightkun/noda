import type { NextConfig } from "next";

const apiUrl = process.env.API_URL ?? "http://localhost:5000";

// Страховка от XSS: даже если чужой скрипт попадёт на страницу, он не загрузит код с другого
// сайта и не отправит туда данные через fetch. 'unsafe-inline' нужен самому Next: он встраивает
// скрипты в HTML, а nonce сделал бы все страницы динамическими. В разработке React нужен eval
const contentSecurityPolicy = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${process.env.NODE_ENV === "development" ? " 'unsafe-eval'" : ""}`,
  "style-src 'self' 'unsafe-inline'",
  // https: — картинки по ссылке в заметках
  "img-src 'self' data: https:",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  // Сайт нельзя открыть во фрейме: иначе поверх кнопок можно положить чужую страницу
  "frame-ancestors 'none'",
].join("; ");

const securityHeaders = [
  { key: "Content-Security-Policy", value: contentSecurityPolicy },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "same-origin" },
];

const nextConfig: NextConfig = {
  // В Docker (client/Dockerfile) NEXT_OUTPUT=standalone: сборка в .next/standalone
  // с server.js и минимумом node_modules. Локально выключено: next start с ним
  // пишет предупреждение «does not work with output: standalone»
  output: process.env.NEXT_OUTPUT === "standalone" ? "standalone" : undefined,
  // По умолчанию прокси рвёт запрос через 30 с, а ответ AI может идти дольше
  experimental: { proxyTimeout: 120_000 },
  async headers() {
    return [{ source: "/:path*", headers: securityHeaders }];
  },
  // Браузер ходит на /api/*, Next проксирует на Express: CORS не нужен
  async rewrites() {
    return [{ source: "/api/:path*", destination: `${apiUrl}/api/:path*` }];
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
