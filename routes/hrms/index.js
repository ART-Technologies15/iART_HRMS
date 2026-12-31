import express from "express";
import authRoutes from "./authRoutes.js";
import attendanceRoutes from "./attendanceRoutes.js";
import leaveRoutes from "./leaveRoutes.js";
import calendarRoutes from "./calendarRoutes.js";
import mailRoutes from "./mailRoutes.js";
import notificationRoutes from "./notificationRoutes.js";
import assestsRoutes from "./assestsRoutes.js";
import todoRoutes from "./todo.routes.js";
import clientAddressBookRoutes from "./clientAddressBook.routes.js";
import feedbackRoutes from "./feedback.routes.js";

const router = express.Router();

router.use("/auth", authRoutes);
router.use("/attendance", attendanceRoutes);
router.use("/leave", leaveRoutes);
router.use("/calendar", calendarRoutes);
router.use("/mail", mailRoutes);
router.use("/notifications", notificationRoutes);
router.use("/assests", assestsRoutes);
router.use("/todo", todoRoutes);
router.use("/client-address-book", clientAddressBookRoutes);
router.use("/feedback", feedbackRoutes);

export default router;
