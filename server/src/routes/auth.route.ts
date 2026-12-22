import { Router } from "express";
import * as authController from "../controllers/auth.controller";
import { loginRateLimit } from "../middlewares/loginRateLimit";
import { registerRateLimit } from "../middlewares/registerRateLimit";
import { requireAuth } from "../middlewares/requireAuth";
import { sandboxRateLimit } from "../middlewares/sandboxRateLimit";

const router = Router();

router.post("/register", registerRateLimit, authController.register);
router.post("/login", loginRateLimit, authController.login);
router.post("/demo", sandboxRateLimit, authController.demo);
router.post("/logout", authController.logout);
router.post("/logout-all", requireAuth, authController.logoutAll);
router.get("/me", requireAuth, authController.me);

export default router;
