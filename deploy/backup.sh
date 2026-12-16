#!/usr/bin/env bash
# Копия базы, хранятся 7 последних. Запускает таймер noda-backup.timer раз в сутки.
# Восстановление — в deploy/README.md, раздел «Бэкапы».
set -euo pipefail
cd "$(dirname "$0")"

dir=/var/backups/noda
keep=7
mkdir -p "$dir"
chmod 700 "$dir"

file="$dir/noda-$(date +%F-%H%M).dump"
# Пишем во временный файл: оборванный дамп не займёт место целой копии
trap 'rm -f "$file.tmp"' EXIT

# -Fc: сжатый формат для pg_restore, восстанавливается выборочно
docker compose exec -T postgres pg_dump -U noda -d noda -Fc > "$file.tmp"
mv "$file.tmp" "$file"

# Самые новые сверху, всё после седьмой удаляем. Имена задаём сами, ls безопасен
# shellcheck disable=SC2012
ls -1t "$dir"/noda-*.dump | tail -n +$((keep + 1)) | xargs -r rm --

echo "Копия: $file ($(du -h "$file" | cut -f1))"
