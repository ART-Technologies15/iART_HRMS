import express from "express";
import {
    punchIn,
    punchOut,
    updateAttendance,
    getAttendanceRecord,
    getMonthlyWorkingHours,
    getOntimeandOnLatePercentage,
    getTodayAttendanceStatus,
    getAttendanceByDateForAdmin,
    getMonthlyAttendanceForAdmin,
    createRegularization,
    updateRegularization,
    updateRegularizationByAdmin,
    getAllRegularization,
    getRegularizationById,
    getDashboardStats,
    getColleaguesAttendanceByDate,
} from "../../controller/hrms/attendanceController.js";
import { protect } from "../../middleware/authMiddleware.js";
import { authorizeRoles } from "../../middleware/hrms/rbacMiddleware.js";
import { ADMIN_HR_ROLES, ADMIN_ONLY, NON_ADMIN_ROLES } from "../../constants/roles.js";
import { validate } from "../../middleware/validate.js";
import {
    regularizationIdParamSchema,
    reviewRegularizationSchema,
    updateAttendanceSchema,
} from "../../validators/hrms/attendance.validator.js";
import { autoMarkAbsentees } from "../../controller/hrms/autoAbsentController.js";

const router = express.Router();

router.post("/punch-in", protect, punchIn);
router.post("/punch-out", protect, punchOut);
router.get("/records/:userId", protect, getAttendanceRecord);
router.put(
    "/update-attendance/",
    protect,
    authorizeRoles(ADMIN_HR_ROLES, {
        message: "Only Admin and HR can update attendance records.",
    }),
    validate(updateAttendanceSchema, { errorMode: "firstMessage" }),
    updateAttendance
);
router.get("/monthly-hours/:userId", protect, getMonthlyWorkingHours);
router.get("/today", protect, getTodayAttendanceStatus);
router.get("/punctuality/:userId", protect, getOntimeandOnLatePercentage);
router.get("/dashboard-stats/:userId", protect, getDashboardStats);
router.post(
    "/auto-absent-leave",
    protect,
    authorizeRoles(ADMIN_ONLY, {
        message: "Only admins can run auto-absent processing.",
    }),
    autoMarkAbsentees
);
router.get(
    "/admin/date/:date",
    protect,
    authorizeRoles(ADMIN_ONLY, {
        message: "Only admins can view attendance by date.",
    }),
    getAttendanceByDateForAdmin
);
router.get(
    "/colleagues/:date",
    protect,
    authorizeRoles(NON_ADMIN_ROLES, {
        message: "This API is only available to non-admin users.",
    }),
    getColleaguesAttendanceByDate
);
router.get(
    "/admin/monthly",
    protect,
    authorizeRoles(ADMIN_ONLY, {
        message: "Only admins can view monthly attendance.",
    }),
    getMonthlyAttendanceForAdmin
);

// ----------------------------------Regularization API's-------------------------------------
router.post("/regularization", protect, createRegularization);
router.put("/regularization/:regularizationId", protect, updateRegularization);
router.put(
    "/regularization/:regularizationId/review",
    protect,
    authorizeRoles(ADMIN_HR_ROLES, {
        message: "Only Admins and HR can review regularization requests.",
    }),
    validate(reviewRegularizationSchema, { errorMode: "firstMessage" }),
    updateRegularizationByAdmin
);
router.get(
    "/regularization",
    protect,
    authorizeRoles(ADMIN_HR_ROLES, {
        message: "You are not authorized to view regularization requests.",
    }),
    getAllRegularization
);
router.get(
    "/regularization/:regularizationId",
    protect,
    validate(regularizationIdParamSchema, { errorMode: "firstMessage" }),
    getRegularizationById
);

export default router;
