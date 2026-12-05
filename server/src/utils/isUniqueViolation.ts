import { DatabaseError } from "pg";

// 23505 — код Postgres для нарушения unique (дубль названия заметки, занятый email)
export const isUniqueViolation = (err: unknown): boolean =>
  err instanceof DatabaseError && err.code === "23505";
