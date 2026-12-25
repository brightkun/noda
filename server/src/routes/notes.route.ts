import { Router } from "express";
import * as cardsController from "../controllers/cards.controller";
import * as notesController from "../controllers/notes.controller";
import { questionsRateLimit } from "../middlewares/aiRateLimit";
import { notesWriteRateLimit } from "../middlewares/notesWriteRateLimit";

const router = Router();

router.get("/", notesController.getNotes);
router.get("/:id", notesController.getNote);
// Без лимита на ИИ: только SQL по уже посчитанным эмбеддингам, шлюз не вызывается
router.get("/:id/similar", notesController.getSimilarNotes);
router.post("/", notesWriteRateLimit, notesController.createNote);
router.put("/:id", notesWriteRateLimit, notesController.updateNote);
router.delete("/:id", notesWriteRateLimit, notesController.deleteNote);
router.post("/:id/questions", questionsRateLimit, cardsController.generateQuestions);

export default router;
