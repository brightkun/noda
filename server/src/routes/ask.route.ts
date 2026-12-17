import { Router } from "express";
import * as askController from "../controllers/ask.controller";
import { askRateLimit } from "../middlewares/aiRateLimit";

const router = Router();

router.post("/", askRateLimit, askController.ask);

export default router;
