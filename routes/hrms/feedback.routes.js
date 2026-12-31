import express from "express";
import { protect } from "../../middleware/authMiddleware.js"; // use your auth middleware
import { feedbackWriteLimiter } from "../../middleware/rateLimiter.js";
import {
    createFeedback,
    getFeedback,
    reactToFeedback,
    removeFeedback,
    updateFeedback,
    getComments,
    addComment,
    removeComment,
    reactToComment,
} from "../../controller/hrms/feedback.controller.js";

const router = express.Router();

router.use(protect);

router.route("/").get(getFeedback).post(feedbackWriteLimiter, createFeedback);
router.put("/:id/reaction", feedbackWriteLimiter, reactToFeedback);
router.put("/:id", feedbackWriteLimiter, updateFeedback);
router.delete("/:id", feedbackWriteLimiter, removeFeedback);

router.route("/:id/comments").get(getComments).post(feedbackWriteLimiter, addComment);
router.delete("/:id/comments/:commentId", feedbackWriteLimiter, removeComment);
router.put("/:id/comments/:commentId/reaction", feedbackWriteLimiter, reactToComment);

export default router;