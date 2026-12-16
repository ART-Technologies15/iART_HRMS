import express from "express";
import { protect } from "../middleware/authMiddleware.js";
import { mailLimiter } from "../middleware/rateLimiter.js";
import { broadcast } from "../controller/MailController.js";

const router = express.Router();

router.post("/broadcast", protect, mailLimiter, broadcast);

export default router;
