# Образ клиента. Контекст сборки — корень репозитория, как у сервера.
# Next собирается в режиме standalone: в .next/standalone лежат server.js и
# только те файлы node_modules, которые реально нужны при запуске

# 1. Зависимости
FROM node:26-alpine AS deps
WORKDIR /app
COPY client/package.json client/package-lock.json ./
RUN npm ci

# 2. Сборка
FROM node:26-alpine AS build
WORKDIR /app
COPY --from=deps /app/node_modules ./node_modules
COPY client/ ./
# Прокси /api/* из next.config.ts вычисляется при сборке: адрес сервера
# вшивается в образ, при запуске его уже не поменять
ARG API_URL=http://server:5000
ENV API_URL=$API_URL
# Включает output: "standalone" в next.config.ts
ENV NEXT_OUTPUT=standalone
ENV NEXT_TELEMETRY_DISABLED=1
RUN npm run build

# 3. Итоговый образ
FROM node:26-alpine
WORKDIR /app
ENV NODE_ENV=production
ENV NEXT_TELEMETRY_DISABLED=1
ENV PORT=3000
# Слушать все интерфейсы контейнера, иначе порт не пробросить наружу
ENV HOSTNAME=0.0.0.0
# Владелец node: Next пишет кеш в .next/ при работе
COPY --from=build --chown=node:node /app/.next/standalone ./
# Статику (чанки JS, CSS, шрифты) standalone не копирует, кладём сами
COPY --from=build --chown=node:node /app/.next/static ./.next/static

USER node
EXPOSE 3000

# Без npm: node — PID 1 и сам получает SIGTERM, Next дожидается текущих запросов
CMD ["node", "server.js"]
