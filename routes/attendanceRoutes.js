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
  getColleaguesAttendanceByDate
} from "../controller/attendanceController.js";
import { protect } from "../middleware/authMiddleware.js";
import { autoMarkAbsentees } from "../controller/autoAbsentController.js";

const router = express.Router();

router.post("/punch-in", protect, punchIn);
router.post("/punch-out", protect, punchOut);
router.get("/records/:userId", protect, getAttendanceRecord);
router.put("/update-attendance/", protect, updateAttendance);
router.get("/monthly-hours/:userId", protect, getMonthlyWorkingHours);
router.get("/today", protect, getTodayAttendanceStatus);
router.get("/punctuality/:userId", protect, getOntimeandOnLatePercentage);
router.get("/dashboard-stats/:userId", protect, getDashboardStats);
router.post("/auto-absent-leave", protect, autoMarkAbsentees);
router.get("/admin/date/:date", protect, getAttendanceByDateForAdmin);
router.get("/colleagues/:date", protect, getColleaguesAttendanceByDate);
router.get("/admin/monthly", protect, getMonthlyAttendanceForAdmin);

// ----------------------------------Regularization API's-------------------------------------
router.post("/regularization", protect, createRegularization);
router.put("/regularization/:regularizationId", protect, updateRegularization);
router.put("/regularization/:regularizationId/review", protect, updateRegularizationByAdmin);
router.get("/regularization", protect, getAllRegularization);
router.get("/regularization/:regularizationId", protect, getRegularizationById);

export default router;
