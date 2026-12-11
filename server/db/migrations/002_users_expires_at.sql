-- Песочница (E1): временный пользователь живёт до expires_at, у обычных null.
-- Частичный индекс: очистке нужны только строки с датой, обычные пользователи в него не попадают
alter table users add column if not exists expires_at timestamptz;

create index if not exists users_expires_at_idx on users (expires_at) where expires_at is not null;
