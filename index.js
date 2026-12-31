import express from "express";
import dotenv from "dotenv";
import cors from "cors";
import connectDB from "./db/dbConnect.js";
import hrmsRoutes from "./routes/hrms/index.js";
import pmRoutes from "./routes/project-management/index.js";
import legacyProjectRoutes from "./routes/project-management/projectRoutes.js";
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

app.use(cors());
app.use(express.json());
app.use("/api", apiLimiter);

// HRMS cron jobs stay on the HRMS side
import "./cron/hrms/leaveCalculator.js";
import "./cron/hrms/Attendanceremindercron.js";

// Mount HRMS routes (exact legacy prefixes preserved)
app.use("/api", hrmsRoutes);

// Mount Project Management routes under /api/pm
app.use("/api/pm", pmRoutes);

// Rollout switch: keep legacy /api/project alive until PROJECTS_ENABLED=false.
// Delete these lines in Phase 6 cleanup once all clients use /api/pm.
if (process.env.PROJECTS_ENABLED !== "false") {
  app.use("/api/project", legacyProjectRoutes);
}

app.get("/", (req, res) => res.send("Attendance Portal & Project Management API is running"));

// Global error-handling middleware
app.use(errorHandler);

const PORT = process.env.PORT_KEY || 5000;
app.listen(PORT, () => console.log(`Server running on port ${PORT}`));

// export default app;
