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
| `setup.sh` | из домашней папки: настройка сервера, можно запускать повторно |
| `docker-compose.prod.yml` | `/opt/noda/docker-compose.yml` (копирует CI) |
| `deploy.sh`, `backup.sh` | `/opt/noda/` (копирует CI) |
| `prod.env.example` | шаблон для `/opt/noda/.env` (создаёт `setup.sh`) |
| `nginx/noda.conf` | `/etc/nginx/sites-available/noda` (ставит `setup.sh`) |
| `systemd/noda-backup.*` | `/etc/systemd/system/` (ставит `setup.sh`) |

Команды разделов 1–3 выполняются на своём компьютере, из корня репозитория и в одном терминале:
переменные `IP` и `DOMAIN` нужны до конца.

## 1. Домен и ключ

```sh
IP=1.2.3.4
DOMAIN=noda.example.com
ssh-keygen -t ed25519 -f ~/.ssh/noda-deploy -N '' -C noda-deploy   # ключ для CI
```

A-запись домена на IP сервера. Проверка: `dig +short $DOMAIN` печатает `$IP`.

У Oracle в консоли должны быть открыты TCP 80 и 443: VCN → Security List → Ingress Rules,
источник `0.0.0.0/0`.

## 2. Сервер

Ubuntu 24.04 на ARM. В образе Oracle пользователь `ubuntu`, на Hetzner вместо него `root`.

```sh
scp -r deploy ubuntu@$IP:
ssh ubuntu@$IP "sudo deploy/setup.sh $DOMAIN '$(cat ~/.ssh/noda-deploy.pub)'"
```

[setup.sh](setup.sh) открывает порты 80 и 443, ставит nginx, certbot и Docker, создаёт пользователя
`deploy` и `/opt/noda/.env` со случайными секретами, включает бэкап по таймеру и получает
сертификат. Если что-то упало, исправь причину и запусти те же две команды ещё раз: готовое
не переделывается. Так же применяются правки `nginx/noda.conf` и `systemd/`: CI их не копирует.

До первого деплоя сайт отвечает 502, это нормально.

## 3. GitHub

```sh
gh secret set DEPLOY_SSH_KEY < ~/.ssh/noda-deploy
ssh-keyscan -t ed25519 $IP | gh secret set DEPLOY_KNOWN_HOSTS
gh variable set DEPLOY_USER --body deploy
gh variable set DEPLOY_DOMAIN --body $DOMAIN
gh variable set DEPLOY_HOST --body $IP   # последней: она включает job deploy
```

Группа `docker` даёт права root, поэтому приватный ключ `deploy` хранится только в секретах
GitHub. Когда деплой прошёл, удали его с компьютера: `rm ~/.ssh/noda-deploy`.

Пока `DEPLOY_HOST` пуст, workflow только собирает образы, job `deploy` пропускается.

## 4. Первый запуск

1. Деплой (или merge в `main`). Job должен стать зелёным:
   ```sh
   gh workflow run deploy.yml
   ```
2. omniroute. Туннель с компьютера, под своим пользователем (у `deploy` есть только ключ CI):
   ```sh
   ssh -L 20128:127.0.0.1:20128 ubuntu@$IP
   ```
   Открыть http://localhost:20128, задать пароль дашборда, подключить провайдера Gemini,
   создать API-ключ. Для похожих заметок у провайдера gemini должен быть ключ Google AI Studio:
   эмбеддинги omniroute получает только по нему. Затем в той же SSH-сессии:
   ```sh
   sudo -iu deploy          # /opt/noda доступна только ему
   cd /opt/noda
   nano .env                # ключ в OMNIROUTE_API_KEY
   docker compose up -d server
   ```
3. Общий демо-пользователь на проде не нужен: у каждого посетителя своя песочница.
   Если заметки сохранялись, пока omniroute не был настроен, досчитать их эмбеддинги:
   ```sh
   docker compose exec server node dist/scripts/embed.js
   ```
4. Проверки из раздела 8.

## 5. Деплой и откат

Деплой: merge в `main`. Откат: на сервере одна команда с sha нужного коммита из `main`:

```sh
sudo -u deploy /opt/noda/deploy.sh <sha>
```

Если новая версия не запустилась, job красный, а сайт лежит до отката: старые контейнеры
к этому моменту уже заменены. Несуществующий sha ничего не меняет.

Миграции не откатываются: если новый коммит менял схему, старый код должен с ней работать.

## 6. Бэкапы

Таймер включает `setup.sh`. После первого деплоя проверить вручную:

```sh
sudo systemctl start noda-backup.service && sudo ls -lh /var/backups/noda
```

Копии в `/var/backups/noda`, хранятся 7 последних. Восстановление (сервер на это
время остановлен, чтобы никто не писал в базу):

```sh
sudo -i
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
sudo -iu deploy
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

# Кука песочницы: HttpOnly; Secure
curl -si -X POST https://noda.example.com/api/auth/demo | grep -i set-cookie
```

Главный сценарий в браузере на проде, с настоящим ИИ:

```sh
cd e2e && npm ci && npx playwright install --only-shell chromium
E2E_BASE_URL=https://noda.example.com npm test
```

Реальный IP в лимитах: 11 входов с неверным паролем с телефона по мобильному интернету,
затем вход с компьютера по домашней сети должен пройти. Если бы Express видел
адрес контейнера Next, лимит был бы общий и компьютер тоже получил бы 429.
