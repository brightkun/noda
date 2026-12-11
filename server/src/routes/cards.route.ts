import { Router } from "express";
import * as cardsController from "../controllers/cards.controller";
import { answerRateLimit } from "../middlewares/aiRateLimit";

const router = Router();

router.post("/:id/answer", answerRateLimit, cardsController.answerCard);

export default router;
