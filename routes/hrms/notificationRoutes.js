import express from "express";
import { protect } from "../../middleware/authMiddleware.js";
import { authorizeRoles } from "../../middleware/hrms/rbacMiddleware.js";
import { ADMIN_ONLY } from "../../constants/roles.js";
import { validate } from "../../middleware/validate.js";
import { createNotificationSchema } from "../../validators/hrms/notification.validator.js";
import {
    createNotification,
    updateNotification,
    getAllNotifications,
    getActiveNotifications,
    inactiveNotification,
    deleteNotification,
} from "../../controller/hrms/notificationController.js";

const router = express.Router();

router.post(
    "/",
    protect,
    authorizeRoles(ADMIN_ONLY, { message: "Only admin can create notifications." }),
    validate(createNotificationSchema, { errorMode: "firstMessage" }),
    createNotification
);
router.put(
    "/:id",
    protect,
    authorizeRoles(ADMIN_ONLY, { message: "Only admin can update notifications." }),
    updateNotification
);
router.get(
    "/",
    protect,
    authorizeRoles(ADMIN_ONLY, { message: "Only admin can view notifications." }),
    getAllNotifications
);
router.get("/active", protect, getActiveNotifications);
router.patch(
    "/:id/status",
    protect,
    authorizeRoles(ADMIN_ONLY, { message: "Only admin can update notifications." }),
    inactiveNotification
);
router.delete(
    "/:id",
    protect,
    authorizeRoles(ADMIN_ONLY, { message: "Only admin can delete notifications." }),
    deleteNotification
);

export default router;
