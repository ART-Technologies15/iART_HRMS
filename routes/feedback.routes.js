import express from "express";
import { protect } from "../middleware/authMiddleware.js"; // use your auth middleware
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
} from "../controller/feedback.controller.js";

const router = express.Router();

router.use(protect);

router.route("/").get(getFeedback).post(createFeedback);
router.put("/:id/reaction", reactToFeedback);
router.put("/:id", updateFeedback);
router.delete("/:id", removeFeedback);

router.route("/:id/comments").get(getComments).post(addComment);
router.delete("/:id/comments/:commentId", removeComment);
router.put("/:id/comments/:commentId/reaction", reactToComment);

export default router;