import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { NoteInput } from "../schemas/notes.schema";

// И из src/utils, и из dist/utils три уровня вверх — корень репозитория,
// в Docker это /app (см. server/Dockerfile)
export const SEED_DIR = join(__dirname, "../../../seed-notes");

// Заметки-примеры из seed-notes: название берётся из имени файла
export const readSeedNotes = (): NoteInput[] =>
  readdirSync(SEED_DIR)
    .filter((file) => file.endsWith(".md"))
    .sort()
    .map((file) => ({
      title: file.replace(/\.md$/, ""),
      body: readFileSync(join(SEED_DIR, file), "utf-8"),
    }));
