"use client";

import Link from "next/link";
import { useMemo } from "react";
import ReactMarkdown, { Components } from "react-markdown";
import { MISSING_LINK_HREF, renderWikiLinks } from "../lib/renderWikiLinks";
import type { NoteRef } from "../model/types";

// [[ссылки]] уже превращены в обычные markdown-ссылки (renderWikiLinks),
// здесь только решаем, чем их рисовать
const components: Components = {
  a: ({ href, children }) => {
    if (href === MISSING_LINK_HREF) {
      return (
        <span className="wikilink-missing" title="Заметки с таким названием ещё нет">
          {children}
        </span>
      );
    }

    if (href?.startsWith("/notes/")) {
      return <Link href={href}>{children}</Link>;
    }

    return (
      <a href={href} target="_blank" rel="noreferrer">
        {children}
      </a>
    );
  },
};

type NoteMarkdownProps = {
  // markdown с [[ссылками]]: текст заметки или ответ ИИ
  body: string;
  // заметки, на которые ссылки ведут; остальные [[ссылки]] помечаются как несуществующие
  links: NoteRef[];
};

export const NoteMarkdown = ({ body, links }: NoteMarkdownProps) => {
  const markdown = useMemo(() => renderWikiLinks(body, links), [body, links]);

  return (
    <div className="note-prose">
      <ReactMarkdown components={components}>{markdown}</ReactMarkdown>
    </div>
  );
};
