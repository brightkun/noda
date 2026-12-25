#!/usr/bin/env bash
# Настройка чистого сервера с Ubuntu 24.04:
#   sudo ./setup.sh <домен> '<публичный ключ CI>'
# Запускается из папки deploy/, скопированной на сервер (deploy/README.md, раздел 2).
# Повторный запуск безопасен: .env и сертификат не пересоздаются. Если что-то
# упало (apt занят автообновлением, DNS ещё не обновился), запусти ещё раз.
set -euo pipefail
cd "$(dirname "$0")"

die() {
  echo "$1" >&2
  exit 1
}

usage="Запуск: sudo ./setup.sh <домен> '<публичный ключ CI>'"
domain="${1:?$usage}"
ci_key="${2:?$usage}"

[[ $EUID -eq 0 ]] || die "Нужен root. $usage"
# Домен уходит в sed и в конфиг nginx
[[ $domain =~ ^[a-z0-9-]+(\.[a-z0-9-]+)+$ ]] || die "Это не домен: $domain"
[[ $ci_key == "ssh-ed25519 "* ]] || die "Второй аргумент — содержимое noda-deploy.pub (ssh-ed25519 ...)"
getent ahostsv4 "$domain" > /dev/null || die "$domain не находится в DNS: сначала A-запись на IP сервера"

echo "== Файрвол"
# Образ Ubuntu от Oracle пропускает только SSH: в конце INPUT стоит REJECT, правила
# вставляем перед ним. Файл правим сами: netfilter-persistent save записал бы туда
# и цепочки Docker. У других провайдеров этого файла нет, шаг пропускается
rules=/etc/iptables/rules.v4
if [[ -f $rules ]] && grep -q '^-A INPUT -j REJECT' "$rules"; then
  for port in 80 443; do
    rule=(-p tcp -m state --state NEW -m tcp --dport "$port" -j ACCEPT)

    if ! grep -qF -- "-A INPUT ${rule[*]}" "$rules"; then
      sed -i "0,/^-A INPUT -j REJECT/s//-A INPUT ${rule[*]}\n&/" "$rules"
    fi
    if ! iptables -C INPUT "${rule[@]}" 2> /dev/null; then
      reject=$(iptables -L INPUT -n --line-numbers | awk '$2 == "REJECT" { print $1; exit }')
      iptables -I INPUT "${reject:-1}" "${rule[@]}"
    fi
  done
fi

echo "== Пакеты"
export DEBIAN_FRONTEND=noninteractive
apt-get update -q
apt-get -o DPkg::Lock::Timeout=300 install -yq nginx certbot curl openssl
command -v docker > /dev/null || curl -fsSL https://get.docker.com | sh

echo "== Пользователь deploy и /opt/noda"
# Группа docker даёт права root через Docker: ключ этого пользователя только у CI
id deploy &> /dev/null || useradd -m -s /bin/bash -G docker deploy
install -d -o deploy -g deploy -m 750 /opt/noda
install -d -o deploy -g deploy -m 700 /home/deploy/.ssh
keys=/home/deploy/.ssh/authorized_keys
# restrict: только команды и scp, без туннелей и терминала
grep -qxF "restrict $ci_key" "$keys" 2> /dev/null || echo "restrict $ci_key" >> "$keys"
chown deploy:deploy "$keys"
chmod 600 "$keys"

# Секреты создаются прямо на сервере и на экран не выводятся.
# hex: в нём нет $ и #, которые compose читает по своим правилам
if [[ ! -f /opt/noda/.env ]]; then
  sed -e "s/^POSTGRES_PASSWORD=$/&$(openssl rand -hex 32)/" \
    -e "s/^OMNIROUTE_WS_BRIDGE_SECRET=$/&$(openssl rand -hex 32)/" prod.env.example |
    install -o deploy -g deploy -m 600 /dev/stdin /opt/noda/.env
fi

echo "== Бэкап раз в сутки"
install -m 644 systemd/noda-backup.service systemd/noda-backup.timer /etc/systemd/system/
systemctl daemon-reload
systemctl enable --now noda-backup.timer

echo "== nginx и сертификат"
site=/etc/nginx/sites-available/noda
mkdir -p /var/www/certbot
rm -f /etc/nginx/sites-enabled/default
ln -sfn "$site" /etc/nginx/sites-enabled/noda

if [[ ! -e /etc/letsencrypt/live/$domain/fullchain.pem ]]; then
  # Без сертификата nginx с полным конфигом не стартует: сначала только блок на 80 порту
  sed "s/noda\.example\.com/$domain/g; /^}/q" nginx/noda.conf > "$site"
  nginx -t
  systemctl reload-or-restart nginx
  # Без почты: Let's Encrypt больше не присылает писем об истечении.
  # Способ проверки и hook certbot запоминает, продлевает сам certbot.timer
  certbot certonly --webroot --webroot-path /var/www/certbot -d "$domain" \
    --deploy-hook "systemctl reload nginx" \
    --register-unsafely-without-email --agree-tos --non-interactive
fi

sed "s/noda\.example\.com/$domain/g" nginx/noda.conf > "$site"
nginx -t
systemctl reload-or-restart nginx

echo "Сервер готов. Дальше раздел 3 в deploy/README.md: секреты GitHub и первый деплой"
