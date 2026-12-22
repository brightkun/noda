# Образ сервера. Контекст сборки — корень репозитория (см. docker-compose.yml):
# кроме server/ нужна seed-notes/ для сида демо-данных.
# Три этапа: в итоговый образ попадают только скомпилированный JS и
# зависимости для запуска, без TypeScript, ts-node и исходников

# 1. Сборка: все зависимости (tsc в devDependencies) и компиляция TS в dist/
FROM node:26-alpine AS build
WORKDIR /app/server
# Сначала только package*.json: пока они не менялись, слой с npm ci берётся из кеша
COPY server/package.json server/package-lock.json ./
RUN npm ci
COPY server/ ./
RUN npm run build

# 2. Зависимости для запуска, без devDependencies
FROM node:26-alpine AS deps
WORKDIR /app/server
COPY server/package.json server/package-lock.json ./
RUN npm ci --omit=dev

# 3. Итоговый образ
FROM node:26-alpine
ENV NODE_ENV=production
WORKDIR /app/server
COPY --from=deps /app/server/node_modules ./node_modules
COPY --from=build /app/server/dist ./dist
COPY server/package.json ./
COPY server/db ./db
# Сид и демо-песочница берут заметки и карточки из ../seed-notes относительно server/
COPY seed-notes /app/seed-notes

# Пользователь node есть в официальном образе: процесс работает не от root
USER node
EXPOSE 5000

# Сначала миграции, потом API: если миграция упала, сервер не стартует.
# exec заменяет sh на node, node становится PID 1 и сам получает SIGTERM
# от docker stop (иначе сигнал достался бы sh, который его не передаёт)
CMD ["sh", "-c", "node dist/scripts/migrate.js && exec node dist/index.js"]
