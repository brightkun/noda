"use client";

import Link from "next/link";
import { NoteMarkdown } from "@/entities/note";
import type { Note } from "@/entities/note";

export const NoteView = ({ note }: { note: Note }) => {
  return (
    <div className="flex flex-col gap-10">
      <NoteMarkdown body={note.body} links={note.links} />

      <section aria-labelledby="backlinks-title" className="border-t pt-6">
        <h2 id="backlinks-title" className="mb-3 text-sm font-medium text-muted-foreground">
          Упоминается в
        </h2>
        {note.backlinks.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            Пока ни одна заметка не ссылается на эту.
          </p>
        ) : (
          <ul className="flex flex-wrap gap-x-5 gap-y-2">
            {note.backlinks.map((backlink) => (
              <li key={backlink.id}>
                <Link href={`/notes/${backlink.id}`} className="marker-link">
                  {backlink.title}
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
};
