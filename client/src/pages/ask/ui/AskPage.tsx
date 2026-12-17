import { AskNotes } from "@/features/ask-notes";

export const AskPage = () => {
  return (
    <div className="mx-auto flex max-w-2xl flex-col gap-8 px-6 py-10 md:px-10 md:py-14">
      <header>
        <h1 className="text-2xl font-semibold tracking-tight">Спросить заметки</h1>
        <p className="mt-2 text-muted-foreground">
          ИИ ищет ответ только в ваших заметках и ссылается на них. Чего в заметках нет, он не
          придумывает.
        </p>
      </header>

      <AskNotes />
    </div>
  );
};
