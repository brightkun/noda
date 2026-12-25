import express from "express";
import cookieParser from "cookie-parser";
import { errorHandler } from "./middlewares/errorHandler";
import { requestLog } from "./middlewares/requestLog";
import { requireAuth } from "./middlewares/requireAuth";
import { sameOriginOnly } from "./middlewares/sameOriginOnly";
import healthRouter from "./routes/health.route";
import authRouter from "./routes/auth.route";
import notesRouter from "./routes/notes.route";
import graphRouter from "./routes/graph.route";
import tagsRouter from "./routes/tags.route";
import reviewRouter from "./routes/review.route";
import cardsRouter from "./routes/cards.route";
import askRouter from "./routes/ask.route";

// CORS не нужен: Next проксирует /api/* на Express через rewrites
const createApi = () => {
  const app = express();

  // Запросы приходят через прокси Next: доверяем его X-Forwarded-For, иначе у всех
  // пользователей был бы один IP и общий лимит попыток входа. Локально Next стоит
  // на localhost (loopback), в Docker — в частной сети compose (uniquelocal)
  app.set("trust proxy", ["loopback", "uniquelocal"]);

  // Первым: id и запись в логе нужны и запросам, которые упадут на разборе тела
  app.use(requestLog);
  app.use(sameOriginOnly);
  app.use(express.json());
  app.use(cookieParser());

  app.use("/api/health", healthRouter);
  app.use("/api/auth", authRouter);

  // Всё, что ниже, доступно только после входа
  app.use("/api", requireAuth);
  app.use("/api/notes", notesRouter);
  app.use("/api/graph", graphRouter);
  app.use("/api/tags", tagsRouter);
  app.use("/api/review", reviewRouter);
  app.use("/api/cards", cardsRouter);
  app.use("/api/ask", askRouter);

  app.use(errorHandler);
  return app;
};

export default createApi;
