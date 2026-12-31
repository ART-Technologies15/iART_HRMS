import express from "express";
import pmAuthRoutes from "./pmAuthRoutes.js";
import projectRoutes from "./projectRoutes.js";

const router = express.Router();

router.use("/auth", pmAuthRoutes);
router.use("/", projectRoutes);

export default router;
