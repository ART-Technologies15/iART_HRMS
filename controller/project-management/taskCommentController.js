import * as taskCommentService from "../../services/project-management/taskComment.service.js";
import { ok } from "../../utils/apiResponse.js";
import { asyncHandler } from "../../utils/asyncHandler.js";

/**
 * POST /tasks/:taskId/comments
 */
export const addTaskComment = asyncHandler(async (req, res) => {
    const { taskId } = req.validated.params;
    const comment = await taskCommentService.addComment(
        taskId,
        req.user,
        req.validated.body
    );
    return ok(res, comment, "Comment added", 201);
});

/**
 * GET /tasks/:taskId/comments
 */
export const getTaskComments = asyncHandler(async (req, res) => {
    const { taskId } = req.validated.params;
    const data = await taskCommentService.getComments(
        taskId,
        req.user,
        req.validated.query
    );
    return ok(res, data, "Comments retrieved");
});

/**
 * DELETE /tasks/:taskId/comments/:commentId
 */
export const deleteTaskComment = asyncHandler(async (req, res) => {
    const { taskId, commentId } = req.validated.params;
    await taskCommentService.deleteComment(taskId, commentId, req.user);
    return ok(res, null, "Comment deleted");
});
