import express from "express";
import { protect, authorizeRoles } from "../middleware/authMiddleware.js";
import { ADMIN_ONLY } from "../constants/roles.js";
import { mailLimiter } from "../middleware/rateLimiter.js";
import { validate } from "../middleware/validate.js";
import { broadcastMailSchema } from "../validators/mail.validator.js";
import { broadcast } from "../controller/MailController.js";

const router = express.Router();

router.post(
    "/broadcast",
    protect,
    authorizeRoles(ADMIN_ONLY, { message: "Only admin can broadcast emails" }),
    mailLimiter,
    validate(broadcastMailSchema, { errorMode: "firstMessage" }),
    broadcast
);

export default router;
