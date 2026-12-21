import { canAddComment, canDeleteComment } from "../policies/task.policy.js";
import * as taskRepo from "../repositories/task.repository.js";
import * as taskCommentRepo from "../repositories/taskComment.repository.js";
import { requireProjectAccess } from "./projectAccess.service.js";
import { AppError } from "../utils/AppError.js";
import { buildPageMeta } from "../utils/pagination.js";

/**
 * Add a comment to an active task inside an accessible project.
 */
export const addComment = async (taskId, user, { message }) => {
    const task = await taskRepo.findActiveById(taskId);
    if (!task) throw new AppError("Task not found", 404);

    const { project, membership } = await requireProjectAccess(task.project, user);
    if (!canAddComment(user, project, membership)) {
        throw new AppError("Not authorized", 403);
    }

    const comment = await taskCommentRepo.create({
        task: task._id,
        project: project._id,
        user: user._id,
        message,
    });
    await comment.populate("user", "name employeeId profilePhoto");
    return comment;
};

/**
 * List paginated comments for a task.
 */
export const getComments = async (taskId, user, { page, limit }) => {
    const task = await taskRepo.findActiveById(taskId);
    if (!task) throw new AppError("Task not found", 404);

    await requireProjectAccess(task.project, user);

    const skip = (page - 1) * limit;
    const [comments, total] = await Promise.all([
        taskCommentRepo.findActiveByTask(task._id, { skip, limit }),
        taskCommentRepo.countActiveByTask(task._id),
    ]);

    return {
        comments,
        ...buildPageMeta(total, page, limit),
    };
};

/**
 * Soft-delete a comment (allowed for comment owner or project manager/lead/admin/hr).
 */
export const deleteComment = async (taskId, commentId, user) => {
    const task = await taskRepo.findActiveById(taskId);
    if (!task) throw new AppError("Task not found", 404);

    const { project, membership } = await requireProjectAccess(task.project, user);

    const comment = await taskCommentRepo.findActiveByIdAndTask(commentId, task._id);
    if (!comment) throw new AppError("Comment not found", 404);

    if (!canDeleteComment(user, project, membership, comment)) {
        throw new AppError("Not authorized", 403);
    }

    await taskCommentRepo.softDelete(comment);
};
