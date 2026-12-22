# Деплой noda (эпики E4–E5)

Один VPS на ARM (Oracle Cloud Always Free, Ampere A1, Ubuntu). На хосте nginx и certbot,
всё остальное в Docker Compose: postgres, redis, omniroute, server, client.

```
браузер ─443─▶ nginx (хост) ─▶ 127.0.0.1:3000 client (Next) ─▶ server:5000 (Express) ─▶ postgres
                                                                   └──────────────▶ omniroute ─▶ Gemini
SSH-туннель ─▶ 127.0.0.1:20128 дашборд omniroute
```

Наружу открыты только 22, 80 и 443. Порты 5432 и 5000 не опубликованы вовсе,
3000 и 20128 слушают только 127.0.0.1.

| Файл | Где на сервере |
| --- | --- |
| `docker-compose.prod.yml` | `/opt/noda/docker-compose.yml` (копирует CI) |
| `deploy.sh`, `backup.sh` | `/opt/noda/` (копирует CI) |
| `prod.env.example` | шаблон для `/opt/noda/.env` |
| `nginx/noda.conf` | `/etc/nginx/sites-available/noda` |
| `systemd/noda-backup.*` | `/etc/systemd/system/` |

## 1. Сервер

Дальше `noda.example.com` — твой домен, `1.2.3.4` — IP сервера.

1. DNS: A-запись домена на IP сервера. Проверка: `dig +short noda.example.com`.
2. Пакеты (Ubuntu):
   ```sh
   sudo apt update && sudo apt install -y nginx certbot
   curl -fsSL https://get.docker.com | sudo sh
   ```
3. Файрвол Oracle, два места:
   - в консоли: VCN → Security List → Ingress Rules: TCP 80 и 443 с `0.0.0.0/0`;
   - на самом сервере в образе Ubuntu от Oracle iptables по умолчанию пропускает только SSH:
     ```sh
     sudo iptables -I INPUT 6 -m state --state NEW -p tcp --dport 80 -j ACCEPT
     sudo iptables -I INPUT 6 -m state --state NEW -p tcp --dport 443 -j ACCEPT
     sudo netfilter-persistent save
     ```
4. Пользователь для деплоя. Группа `docker` даёт права root через Docker, поэтому
   ключ этого пользователя хранится только в секретах GitHub:
   ```sh
   sudo useradd -m -s /bin/bash -G docker deploy
   sudo install -d -o deploy -g deploy -m 750 /opt/noda
   ```
5. Ключ для CI. На своём компьютере:
   ```sh
   ssh-keygen -t ed25519 -f noda-deploy -N '' -C noda-deploy
   ssh-keyscan -t ed25519 1.2.3.4 > noda-known-hosts
   ```
   `noda-deploy.pub` дописать на сервере в `/home/deploy/.ssh/authorized_keys`
   (каталог `700`, файл `600`, владелец `deploy`).
6. Секреты на сервере, под `deploy`:
   ```sh
   cd /opt/noda
   # содержимое prod.env.example из репозитория
   nano .env && chmod 600 .env
   openssl rand -base64 32   # для POSTGRES_PASSWORD, JWT_SECRET, OMNIROUTE_WS_BRIDGE_SECRET
   ```
   В `POSTGRES_PASSWORD` без символов `$` и `#`: compose читает `.env` по своим правилам.

## 2. HTTPS

Первый сертификат через `--standalone` (certbot сам слушает 80, nginx на это время
остановлен), потом продление переключается на webroot, чтобы nginx не останавливать.

```sh
sudo systemctl stop nginx
sudo certbot certonly --standalone -d noda.example.com -m почта@example.com --agree-tos -n

sudo mkdir -p /var/www/certbot
sudo cp noda.conf /etc/nginx/sites-available/noda
sudo sed -i 's/noda.example.com/твой.домен/g' /etc/nginx/sites-available/noda
sudo ln -s /etc/nginx/sites-available/noda /etc/nginx/sites-enabled/noda
sudo rm /etc/nginx/sites-enabled/default
sudo nginx -t && sudo systemctl start nginx

# Продление через webroot + перечитать nginx после нового сертификата
sudo certbot reconfigure --cert-name noda.example.com \
  --webroot --webroot-path /var/www/certbot \
  --deploy-hook "systemctl reload nginx"
sudo certbot renew --dry-run
```

Автопродление делает `certbot.timer` из пакета: `systemctl list-timers | grep certbot`.

## 3. GitHub

Settings → Secrets and variables → Actions:

| Тип | Имя | Значение |
| --- | --- | --- |
| Variable | `DEPLOY_HOST` | `1.2.3.4` |
| Variable | `DEPLOY_USER` | `deploy` |
| Variable | `DEPLOY_DOMAIN` | `noda.example.com` |
| Secret | `DEPLOY_SSH_KEY` | содержимое `noda-deploy` (приватный) |
| Secret | `DEPLOY_KNOWN_HOSTS` | содержимое `noda-known-hosts` |

Пока `DEPLOY_HOST` пуст, workflow только собирает образы, job `deploy` пропускается.

GHCR создаёт пакеты приватными. После первой сборки: профиль → Packages →
`noda-server` и `noda-client` → Package settings → Change visibility → Public.
Иначе сервер не скачает образы без `docker login`.

## 4. Первый запуск

1. Actions → Deploy → Run workflow (или merge в `main`). Job должен стать зелёным.
2. omniroute. С компьютера:
   ```sh
   ssh -L 20128:127.0.0.1:20128 deploy@1.2.3.4
   ```
   Открыть http://localhost:20128, задать пароль дашборда, подключить провайдера Gemini,
   создать API-ключ. Для похожих заметок у провайдера gemini должен быть ключ Google AI Studio:
   эмбеддинги omniroute получает только по нему. Ключ в `/opt/noda/.env` → `OMNIROUTE_API_KEY`, затем
   ```sh
   cd /opt/noda && docker compose up -d server
   ```
3. Демо-данные (если задан `DEMO_PASSWORD`):
   ```sh
   docker compose exec server node dist/scripts/seed.js
   ```
   Если заметки сохранялись, пока omniroute не был настроен, досчитать их эмбеддинги:
   ```sh
   docker compose exec server node dist/scripts/embed.js
   ```

## 5. Деплой и откат

Деплой: merge в `main`. Откат: на сервере одна команда с sha нужного коммита из `main`:

```sh
/opt/noda/deploy.sh <sha>
```

Миграции не откатываются: если новый коммит менял схему, старый код должен с ней работать.

## 6. Бэкапы

```sh
sudo cp systemd/noda-backup.service systemd/noda-backup.timer /etc/systemd/system/
sudo systemctl daemon-reload && sudo systemctl enable --now noda-backup.timer
sudo systemctl start noda-backup.service && ls -lh /var/backups/noda
```

Копии в `/var/backups/noda`, хранятся 7 последних. Восстановление (сервер на это
время остановлен, чтобы никто не писал в базу):

```sh
cd /opt/noda
docker compose stop server
docker compose exec -T postgres pg_restore -U noda -d noda --clean --if-exists \
  < /var/backups/noda/noda-ГГГГ-ММ-ДД-ЧЧММ.dump
docker compose start server
```

Копии лежат на том же диске, что и база: от удаления данных защищают, от потери
сервера нет. Если понадобится, следующий шаг — `rclone` в облако.

## 7. Логи

Сервер пишет одну строку JSON на запрос и одну на каждый вызов ИИ. Id запроса приходит
в заголовке ответа `X-Request-Id`: в браузере F12 → Network → запрос → Headers.

```sh
cd /opt/noda
docker compose logs --no-log-prefix server | grep <id>                  # запрос, вызовы ИИ и причина
docker compose logs --no-log-prefix server | grep '"level":"error"'     # все ошибки
docker compose logs --no-log-prefix server | grep '"msg":"Вызов ИИ"'    # модель, время, токены
```

Хранится до 50 МБ. Деплой пересоздаёт контейнер, и старый лог исчезает вместе с ним.

## 8. Проверка по критериям ТЗ

```sh
curl -sI http://noda.example.com | head -3         # 301 на https://
curl -s https://noda.example.com/api/health         # {"status":"ok"}
nc -zv -w3 1.2.3.4 5432; nc -zv -w3 1.2.3.4 5000    # оба: refused или timeout
nc -zv -w3 1.2.3.4 3000; nc -zv -w3 1.2.3.4 20128   # тоже недоступны снаружи

# Кука: HttpOnly; Secure
curl -si https://noda.example.com/api/auth/login -H 'content-type: application/json' \
  -d '{"email":"demo@noda.local","password":"..."}' | grep -i set-cookie
```

Реальный IP в лимитах: 10 неверных паролей с телефона по мобильному интернету,
затем вход с компьютера по домашней сети должен пройти. Если бы Express видел
адрес контейнера Next, лимит был бы общий и компьютер тоже получил бы 429.
