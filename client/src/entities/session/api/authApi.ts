import { http } from "@/shared/api/http";
import { Credentials, User } from "../model/types";

// Кука сессии httpOnly: её ставит и стирает сервер, клиент токена не видит
export const authApi = {
  me: async () => (await http.get<User>("/auth/me")).data,

  login: async (credentials: Credentials) =>
    (await http.post<User>("/auth/login", credentials)).data,

  register: async (credentials: Credentials) =>
    (await http.post<User>("/auth/register", credentials)).data,

  // Временный пользователь с заметками-примерами, удаляется через сутки
  demo: async () => (await http.post<User>("/auth/demo")).data,

  logout: async () => {
    await http.post("/auth/logout");
  },

  // Завершает все сессии пользователя, включая эту
  logoutAll: async () => {
    await http.post("/auth/logout-all");
  },
};
