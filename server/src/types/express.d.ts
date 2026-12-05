// Расширяем тип Request Express: requireAuth кладёт сюда id пользователя из сессии.
// Без этого пришлось бы писать (req as any).userId и терять проверку типов.
declare global {
  namespace Express {
    interface Request {
      userId?: number;
    }
  }
}

export {};
