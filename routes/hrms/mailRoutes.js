import express from "express";
import { protect } from "../../middleware/authMiddleware.js";
import { authorizeRoles } from "../../middleware/hrms/rbacMiddleware.js";
import { ADMIN_ONLY } from "../../constants/roles.js";
import { mailLimiter } from "../../middleware/rateLimiter.js";
import { validate } from "../../middleware/validate.js";
import { broadcastMailSchema } from "../../validators/hrms/mail.validator.js";
import { broadcast } from "../../controller/hrms/MailController.js";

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
