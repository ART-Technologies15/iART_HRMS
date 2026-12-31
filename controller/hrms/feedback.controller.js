import * as feedbackService from "../../services/hrms/feedback.service.js";
import { AppError } from "../../utils/AppError.js";

const fail = (res, status, message) => res.status(status).json({ success: false, message });

const handleError = (res, err, logLabel, fallbackMessage) => {
    if (err instanceof AppError) return fail(res, err.statusCode, err.message);
    if (err.name === "ValidationError") return fail(res, 400, "Invalid feedback");
    console.error(logLabel, err.message);
    return fail(res, 500, fallbackMessage);
};

export const createFeedback = async (req, res) => {
    try {
        const feedback = await feedbackService.createFeedback(req.user, req.body);
        return res.status(201).json({ success: true, feedback });
    } catch (err) {
        return handleError(res, err, "Error creating feedback:", "Unable to submit feedback");
    }
};

export const getFeedback = async (req, res) => {
    try {
        const { feedback, pagination } = await feedbackService.getFeedback(req.user, req.query);
        return res.json({ success: true, feedback, pagination });
    } catch (err) {
        return handleError(res, err, "Error fetching feedback:", "Unable to load feedback");
    }
};

export const updateFeedback = async (req, res) => {
    try {
        const feedback = await feedbackService.updateFeedback(req.user, req.params.id, req.body);
        return res.json({ success: true, feedback });
    } catch (err) {
        return handleError(res, err, "Error updating feedback:", "Unable to update feedback");
    }
};

export const reactToFeedback = async (req, res) => {
    try {
        const feedback = await feedbackService.reactToFeedback(req.user, req.params.id, req.body);
        return res.json({ success: true, feedback });
    } catch (err) {
        return handleError(res, err, "Error reacting to feedback:", "Unable to save your reaction");
    }
};

export const removeFeedback = async (req, res) => {
    try {
        await feedbackService.removeFeedback(req.user, req.params.id);
        return res.json({ success: true });
    } catch (err) {
        return handleError(res, err, "Error removing feedback:", "Unable to remove feedback");
    }
};

export const getComments = async (req, res) => {
    try {
        const comments = await feedbackService.getComments(req.user, req.params.id);
        return res.json({ success: true, comments });
    } catch (err) {
        return handleError(res, err, "Error fetching comments:", "Unable to load comments");
    }
};

export const addComment = async (req, res) => {
    try {
        const comment = await feedbackService.addComment(req.user, req.params.id, req.body);
        return res.status(201).json({ success: true, comment });
    } catch (err) {
        return handleError(res, err, "Error adding comment:", "Unable to add comment");
    }
};

export const removeComment = async (req, res) => {
    try {
        await feedbackService.removeComment(req.user, req.params.id, req.params.commentId);
        return res.json({ success: true });
    } catch (err) {
        return handleError(res, err, "Error removing comment:", "Unable to remove comment");
    }
};

export const reactToComment = async (req, res) => {
    try {
        const comment = await feedbackService.reactToComment(
            req.user,
            req.params.id,
            req.params.commentId,
            req.body
        );
        return res.json({ success: true, comment });
    } catch (err) {
        return handleError(res, err, "Error reacting to comment:", "Unable to save your reaction");
    }
};
