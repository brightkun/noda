import { pool } from "../plugins/pg";
import { apiError } from "../utils/apiError";
import { describeError, log } from "../utils/logger";
import { embed, embeddingModel } from "./ai.service";

// Сколько заметок за один запрос к шлюзу
const BATCH_SIZE = 50;
// Как в промптах: длиннее модель всё равно обрежет, а запрос станет тяжелее
const MAX_TEXT_LENGTH = 4000;
// Похожие заметки: не больше 3 и только достаточно близкие по смыслу.
// Близость у этой модели сжата: даже совсем далёкие тексты дают около 0.5.
// Порог проверен на seed-notes прогоном npm run eval 22.12.2026: выше 0.68 лежат 21 из 25 пар,
// связанных ссылками вручную, и 16 из 111 несвязанных (Docker и Git ветки, REST API и React Query).
// При 0.64 несвязанных уже 41, при 0.7 их 5, и большинству заметок предложить нечего
const SIMILAR_LIMIT = 3;
export const SIMILAR_MIN_SCORE = 0.68;

type PendingNote = { id: number; title: string; body: string };

export type SimilarNote = { id: number; title: string; score: number };

// ready — эмбеддинг есть, список настоящий. pending — считается прямо сейчас, скоро будет.
// unavailable — эмбеддинга нет и никто его не считает: ИИ недоступен или выключен
export type SimilarNotes = {
  status: "ready" | "pending" | "unavailable";
  notes: SimilarNote[];
};

// Название тоже несёт смысл: у короткой заметки оно бывает важнее текста
export const noteText = (note: { title: string; body: string }) => `${note.title}\n\n${note.body}`.slice(0, MAX_TEXT_LENGTH);

// Досчитывает эмбеддинги заметок пользователя, у которых их нет (null), одним запросом к шлюзу.
// Ошибку не бросает: заметка к этому моменту уже сохранена, и сбой ИИ не должен
// выглядеть для пользователя как сбой сохранения. Непосчитанные останутся null,
// их подхватит следующее сохранение или npm run db:embed.
// Возвращает, сколько заметок получили эмбеддинг
export const embedPendingNotes = async (userId: number): Promise<number> => {
  const model = embeddingModel();

  if (!model) return 0;

  try {
    const { rows } = await pool.query<PendingNote>(
      `select id, title, body from notes
       where user_id = $1 and embedding is null
       order by id
       limit $2`,
      [userId, BATCH_SIZE],
    );

    if (rows.length === 0) return 0;

    const vectors = await embed(model, rows.map(noteText));
    let saved = 0;

    for (const [i, note] of rows.entries()) {
      const vector = vectors[i];
      if (!vector) continue;

      // Пока шёл запрос к ИИ, заметку могли изменить, и вектор уже про старый текст.
      // Поэтому title и body в условии: не совпали — не записываем, посчитаем в следующий раз.
      // pgvector принимает вектор текстом вида [0.1,0.2,...], это ровно JSON массива
      const { rowCount } = await pool.query(
        `update notes set embedding = $1::vector
         where id = $2 and user_id = $3 and embedding is null and title = $4 and body = $5`,
        [JSON.stringify(vector), note.id, userId, note.title, note.body],
      );
      saved += rowCount ?? 0;
    }

    return saved;
  } catch (err) {
    log.error("Эмбеддинги заметок не посчитаны", { userId, error: describeError(err) });
    return 0;
  }
};

// Фоновые подсчёты, по одному на пользователя. Хранятся в памяти: сервер один,
// а при перезапуске ничего не теряется, непосчитанные заметки остаются с null
const jobs = new Map<number, Promise<void>>();
const repeatFor = new Set<number>();

// Запускает подсчёт эмбеддингов в фоне и сразу возвращается. Если для пользователя он уже
// идёт, второй параллельно не нужен: текущий по окончании проверит заметки ещё раз
export const scheduleEmbedding = (userId: number): void => {
  if (!embeddingModel()) return;

  if (jobs.has(userId)) {
    repeatFor.add(userId);
    return;
  }

  const run = async () => {
    do {
      repeatFor.delete(userId);
      await embedPendingNotes(userId);
    } while (repeatFor.has(userId));

    jobs.delete(userId);
  };

  jobs.set(userId, run());
};

// Дождаться всех фоновых подсчётов: перед закрытием пула БД и в тестах
export const waitForEmbeddings = async (): Promise<void> => {
  while (jobs.size > 0) await Promise.all(jobs.values());
};

// Заметки, близкие по смыслу к данной, с которыми у неё ещё нет связи ни в одну сторону.
// <=> в pgvector — косинусное расстояние (0 — одно направление), близость = 1 - расстояние.
// Пока у заметки нет эмбеддинга, сравнивать не с чем: вместо списка отдаём причину
export const findSimilarNotes = async (userId: number, noteId: number): Promise<SimilarNotes> => {
  // До запроса к базе: если подсчёт закончится между ними, клиент просто спросит ещё раз
  const isRunning = jobs.has(userId);
  const { rows: found } = await pool.query<{ hasEmbedding: boolean }>(
    `select embedding is not null as "hasEmbedding" from notes where id = $1 and user_id = $2`,
    [noteId, userId],
  );
  const note = found[0];

  if (!note) throw apiError.notFound("Заметка не найдена");

  if (!note.hasEmbedding) return { status: isRunning ? "pending" : "unavailable", notes: [] };

  const { rows } = await pool.query<SimilarNote>(
    `select n.id, n.title, 1 - (n.embedding <=> s.embedding) as score
     from notes s
     join notes n on n.user_id = s.user_id and n.id <> s.id
     where s.id = $1 and s.user_id = $2
       and n.embedding is not null
       and 1 - (n.embedding <=> s.embedding) >= $3
       and not exists (
         select 1 from note_links l
         where (l.from_id = s.id and l.to_id = n.id) or (l.from_id = n.id and l.to_id = s.id)
       )
     order by n.embedding <=> s.embedding, n.id
     limit $4`,
    [noteId, userId, SIMILAR_MIN_SCORE, SIMILAR_LIMIT],
  );

  return { status: "ready", notes: rows };
};
