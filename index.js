import express from "express";
import dotenv from "dotenv";
import connectDB from "./db/dbConnect.js";
import authRoutes from "./routes/authRoutes.js";
import attendanceRoutes from "./routes/attendanceRoutes.js";
import leaveRoutes from "./routes/leaveRoutes.js";
import calendarRoutes from "./routes/calendarRoutes.js";
import mailRoutes from "./routes/mailRoutes.js";
import notificationRoutes from "./routes/notificationRoutes.js";
import assestsRoutes from "./routes/assestsRoutes.js";
import projectRoutes from "./routes/projectRoutes.js";
import todoRoutes from "./routes/todo.routes.js";
import clientAddressBookRoutes from "./routes/clientAddressBook.routes.js";
import feedbackRoutes from "./routes/feedback.routes.js";
import cors from "cors";
import morgan from "morgan";
import { apiLimiter } from "./middleware/rateLimiter.js";
import { errorHandler } from "./middleware/errorHandler.js";

dotenv.config();
connectDB();

const app = express();

if (process.env.TRUST_PROXY !== undefined) {
  const rawTrustProxy = process.env.TRUST_PROXY.trim();
  const numericHops = Number(rawTrustProxy);
  const trustProxyValue =
    rawTrustProxy !== "" && Number.isInteger(numericHops)
      ? numericHops
      : rawTrustProxy === "true"
        ? 1
        : rawTrustProxy === "false"
          ? false
          : rawTrustProxy;
  app.set("trust proxy", trustProxyValue);
}

// app.use(morgan("common"));
app.use(cors());
app.use(express.json());
app.use("/api", apiLimiter);

import "./cron/leaveCalculator.js";
import "./cron/Attendanceremindercron.js";
// routes
app.use("/api/auth", authRoutes);
app.use("/api/attendance", attendanceRoutes);
app.use("/api/leave", leaveRoutes);
app.use("/api/calendar", calendarRoutes);
app.use("/api/mail", mailRoutes);
app.use("/api/notifications", notificationRoutes);
app.use("/api/assests", assestsRoutes);
app.use("/api/project", projectRoutes);
app.use("/api/todo", todoRoutes);
app.use("/api/client-address-book", clientAddressBookRoutes);
app.use("/api/feedback", feedbackRoutes);
app.get("/", (req, res) => res.send("Attendance Portal API is running"));

// Global error-handling middleware
app.use(errorHandler);

const PORT = process.env.PORT_KEY || 5000;
app.listen(PORT, () => console.log(`Server running on port ${PORT}`));

// export default app;
