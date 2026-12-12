export type User = {
  id: number;
  email: string;
  // ISO-дата удаления песочницы; у обычного пользователя null
  expiresAt: string | null;
};

export type Credentials = {
  email: string;
  password: string;
};
