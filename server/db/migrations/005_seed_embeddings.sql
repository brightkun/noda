-- Эмбеддинги заметок-примеров (seed-notes). Во всех песочницах эти заметки одинаковые,
-- поэтому вектор считается один раз, а новая песочница его копирует и не ходит в ИИ.
-- title и body хранятся, чтобы заметить правку заметки в seed-notes, model — смену модели:
-- в обоих случаях старый вектор не подходит, и сервер пересчитает его при старте
create table if not exists seed_embeddings (
  title text primary key,
  body text not null,
  model text not null,
  embedding vector(768) not null
);
