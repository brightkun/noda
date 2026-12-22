export type NoteListItem = {
  id: number;
  title: string;
  createdAt: string;
  tags: string[];
};

export type NoteRef = {
  id: number;
  title: string;
};

export type Note = NoteListItem & {
  body: string;
  links: NoteRef[];
  backlinks: NoteRef[];
};

// Близкая по смыслу заметка без связи с текущей. score — косинусная близость эмбеддингов, до 1
export type SimilarNote = NoteRef & {
  score: number;
};

// pending — ИИ ещё обрабатывает сохранённую заметку, unavailable — не обработал
export type SimilarNotes = {
  status: "ready" | "pending" | "unavailable";
  notes: SimilarNote[];
};

export type NoteInput = {
  title: string;
  body: string;
};
