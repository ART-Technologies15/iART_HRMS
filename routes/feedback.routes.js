import express from "express";
import { protect } from "../middleware/authMiddleware.js"; // use your auth middleware
import {
    createFeedback,
    getFeedback,
    reactToFeedback,
    removeFeedback,
    updateFeedback
} from "../controller/feedback.controller.js";

const router = express.Router();

router.use(protect);

router.route("/").get(getFeedback).post(createFeedback);
router.put("/:id/reaction", reactToFeedback);
router.put("/:id", updateFeedback);
router.delete("/:id", removeFeedback);

export default router;