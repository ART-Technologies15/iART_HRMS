import express from "express";
import {
    changeClientPassword,
    clientLogin,
    getMe,
    staffLogin,
} from "../../controller/project-management/pmAuthController.js";
import { protectAny, protectClient } from "../../middleware/authMiddleware.js";
import { authLimiter } from "../../middleware/rateLimiter.js";
import { validate } from "../../middleware/validate.js";
import {
    changeClientPasswordSchema,
    loginSchema,
} from "../../validators/project-management/pmAuth.validator.js";

const router = express.Router();

router.post("/login", authLimiter, validate(loginSchema), staffLogin);
router.post("/client/login", authLimiter, validate(loginSchema), clientLogin);
router.patch(
    "/client/change-password",
    protectClient,
    validate(changeClientPasswordSchema),
    changeClientPassword
);
router.get("/me", protectAny, getMe);

export default router;
