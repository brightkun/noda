-- SM-2 (G): число успешных повторений подряд. От него зависит следующий интервал:
-- 0 → 1 день, 1 → 6 дней, дальше интервал × ease.
-- Карточкам с лесенки 1/3/7 счётчик восстанавливается по интервалу: 0 → 0, 1–5 → 1, от 6 → 2
alter table cards add column if not exists repetitions int not null default 0;

update cards
set repetitions = case
  when interval_days = 0 then 0
  when interval_days < 6 then 1
  else 2
end;
