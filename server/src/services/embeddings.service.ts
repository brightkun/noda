import { pool } from "../plugins/pg";
import { apiError } from "../utils/apiError";
import { embed, embeddingModel } from "./ai.service";

// Сколько заметок за один запрос к шлюзу: песочница целиком уходит одним запросом
const BATCH_SIZE = 50;
// Как в промптах: длиннее модель всё равно обрежет, а запрос станет тяжелее
const MAX_TEXT_LENGTH = 4000;
// Похожие заметки: не больше 3 и только достаточно близкие по смыслу.
// Близость у этой модели сжата: даже совсем далёкие тексты дают около 0.5, а заметки
// одной области (seed-notes, всё про веб) — 0.55–0.83. Порог подобран на seed-notes:
// у уже связанных в среднем 0.73, у несвязанных 0.64, выше 0.68 остаются осмысленные пары
// (Docker → Git ветки, JWT → REST API), ниже начинается «всё со всем»
const SIMILAR_LIMIT = 3;
const SIMILAR_MIN_SCORE = 0.68;

type PendingNote = { id: number; title: string; body: string };

export type SimilarNote = { id: number; title: string; score: number };

// Название тоже несёт смысл: у короткой заметки оно бывает важнее текста
const noteText = (note: PendingNote) => `${note.title}\n\n${note.body}`.slice(0, MAX_TEXT_LENGTH);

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
    console.error(`Эмбеддинги заметок пользователя ${userId} не посчитаны:`, err);
    return 0;
  }
};

// Заметки, близкие по смыслу к данной, с которыми у неё ещё нет связи ни в одну сторону.
// <=> в pgvector — косинусное расстояние (0 — одно направление), близость = 1 - расстояние.
// Пока у заметки нет эмбеддинга, сравнивать не с чем: s.embedding null, и строк не будет
export const findSimilarNotes = async (userId: number, noteId: number): Promise<SimilarNote[]> => {
  const { rowCount } = await pool.query("select 1 from notes where id = $1 and user_id = $2", [
    noteId,
    userId,
  ]);

  if (!rowCount) throw apiError.notFound("Заметка не найдена");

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

  return rows;
};
