import express from "express";
import {
    addOrUpdateCalendarMonth,
    getCalendarMonths,
    deleteCalendarMonth,
    autoGenerateWeekends,
} from "../../controller/hrms/CalendarController.js";
import { protect } from "../../middleware/authMiddleware.js";
import { authorizeRoles } from "../../middleware/hrms/rbacMiddleware.js";
import { ADMIN_ONLY } from "../../constants/roles.js";
import { validate } from "../../middleware/validate.js";
import {
    generateWeekendsSchema,
    saveCalendarMonthSchema,
} from "../../validators/hrms/calendar.validator.js";

const router = express.Router();
const adminOnly = authorizeRoles(ADMIN_ONLY, { message: "Access denied. Admins only." });

router.post(
    "/",
    protect,
    adminOnly,
    validate(saveCalendarMonthSchema, { errorMode: "firstMessage" }),
    addOrUpdateCalendarMonth
);
router.get("/", protect, getCalendarMonths);
router.delete("/:id", protect, adminOnly, deleteCalendarMonth);
router.post(
    "/generate-weekends",
    protect,
    adminOnly,
    validate(generateWeekendsSchema, { errorMode: "firstMessage" }),
    autoGenerateWeekends
);

export default router;
