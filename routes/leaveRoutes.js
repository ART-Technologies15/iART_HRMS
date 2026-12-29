import express from "express";
import {
    ApplyLeave,
    updateLeaveStatus,
    getMyLeaves,
    getLeavesForAdmin,
    updatePendingLeave,
} from "../controller/LeaveController.js";
import { protect, authorizeRoles } from "../middleware/authMiddleware.js";
import { ADMIN_ONLY } from "../constants/roles.js";
import { validate } from "../middleware/validate.js";
import {
    applyLeaveSchema,
    updateLeaveStatusSchema,
    updatePendingLeaveSchema,
} from "../validators/leave.validator.js";

const router = express.Router();

router.post(
    "/apply-leave",
    protect,
    validate(applyLeaveSchema, { errorMode: "firstMessage" }),
    ApplyLeave
);
router.get("/my-leaves/:userId", protect, getMyLeaves);
router.get(
    "/admin",
    protect,
    authorizeRoles(ADMIN_ONLY, { message: "Only admins can view all leave records." }),
    getLeavesForAdmin
);
router.patch(
    "/update/:leaveId",
    protect,
    validate(updateLeaveStatusSchema, { errorMode: "firstMessage" }),
    updateLeaveStatus
);
router.patch(
    "/update-leave/:leaveId",
    protect,
    validate(updatePendingLeaveSchema, { errorMode: "firstMessage" }),
    updatePendingLeave
);

export default router;
