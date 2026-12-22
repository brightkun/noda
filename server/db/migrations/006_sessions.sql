-- Сессии входа вместо JWT. В куке случайный токен, здесь только его SHA-256:
-- по утёкшей копии базы войти нельзя. Удалили строку — токен сразу перестал работать.
-- Истёкшие строки раз в час удаляет сервер, для этого индекс по expires_at
create table if not exists sessions (
  token_hash bytea primary key,
  user_id int not null references users(id) on delete cascade,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null
);

create index if not exists sessions_user_idx on sessions (user_id);
create index if not exists sessions_expires_at_idx on sessions (expires_at);
