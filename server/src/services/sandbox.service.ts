import { randomUUID } from "node:crypto";
import { pool } from "../plugins/pg";
import { SANDBOX_TTL_SECONDS } from "../config/demo";
import { readSeedNotes } from "../utils/readSeedNotes";
import { withTransaction } from "../utils/withTransaction";
import { PublicUser } from "./auth.service";
import { embedPendingNotes } from "./embeddings.service";
import { insertNotes } from "./notes.service";

// Временный пользователь с копией заметок-примеров. Всё в одной транзакции:
// если заметки не вставились, пустой песочницы в базе не останется
export const createSandbox = async (): Promise<PublicUser> => {
  const notes = readSeedNotes();

  const sandboxUser = await withTransaction(async (client) => {
    // "!" — не хеш bcrypt: login такой хеш отвергает, войти по паролю нельзя.
    // .invalid — зарезервированный домен, письмо на такой адрес уйти не может
    const { rows } = await client.query<PublicUser>(
      `insert into users (email, password_hash, expires_at)
       values ($1, '!', now() + make_interval(secs => $2))
       returning id, email, expires_at as "expiresAt"`,
      [`demo-${randomUUID()}@noda.invalid`, SANDBOX_TTL_SECONDS],
    );
    const user = rows[0];

    if (!user) throw new Error("Песочница не создалась");

    await insertNotes(client, user.id, notes);
    return user;
  });

  // Эмбеддинги всех заметок-примеров одним запросом к ИИ, уже после коммита:
  // если ИИ недоступен, песочница всё равно открывается, просто без «Похожих заметок»
  await embedPendingNotes(sandboxUser.id);
  return sandboxUser;
};

// Заметки, карточки и теги удаляет каскад (on delete cascade в схеме)
export const deleteExpiredSandboxes = async (): Promise<number> => {
  const { rowCount } = await pool.query("delete from users where expires_at <= now()");

  return rowCount ?? 0;
};
