#!/usr/bin/env bash
# Деплой и откат одной командой: ./deploy.sh <sha коммита в main>
# Запускает workflow деплоя по SSH; для отката запусти руками со старым sha.
# Миграции применяет контейнер сервера при старте. Откат кода схему назад
# не откатывает: старый код должен работать с новой схемой.
set -euo pipefail
cd "$(dirname "$0")"

tag="${1:?Укажи тег образа: ./deploy.sh <sha коммита>}"
# Тег уходит в sed и в имя образа: пропускаем только hex
if [[ ! "$tag" =~ ^[0-9a-f]{7,40}$ ]]; then
  echo "Тег должен быть sha коммита, получено: $tag" >&2
  exit 1
fi

# Сначала скачиваем: если такого тега нет, .env и работающие контейнеры не тронуты
NODA_TAG="$tag" docker compose pull --quiet

# Тег в .env, чтобы ручные docker compose ps/logs/up видели ту же версию
if grep -q '^NODA_TAG=' .env; then
  sed -i "s/^NODA_TAG=.*/NODA_TAG=$tag/" .env
else
  echo "NODA_TAG=$tag" >> .env
fi

# --wait: команда падает, если сервер или клиент не стали healthy
docker compose up -d --remove-orphans --wait --wait-timeout 180

# Старые образы копятся с каждым деплоем: убираем те, что старше недели
docker image prune -af --filter "until=168h" > /dev/null

echo "Развёрнут $tag"
