import { Router } from "express";
import * as authController from "../controllers/auth.controller";
import { loginRateLimit } from "../middlewares/loginRateLimit";
import { requireAuth } from "../middlewares/requireAuth";

const router = Router();

router.post("/register", authController.register);
router.post("/login", loginRateLimit, authController.login);
router.post("/logout", authController.logout);
router.get("/me", requireAuth, authController.me);

export default router;
