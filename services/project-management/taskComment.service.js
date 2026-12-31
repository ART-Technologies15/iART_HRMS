import { VISIBILITY } from "../../constants/project-management/projectConstants.js";
import {
    buildActorFields,
    isClientActor,
} from "../../policies/project-management/project.policy.js";
import {
    canAddComment,
    canDeleteComment,
    canViewTask,
} from "../../policies/project-management/task.policy.js";
import * as taskRepo from "../../repositories/project-management/task.repository.js";
import * as taskCommentRepo from "../../repositories/project-management/taskComment.repository.js";
import { requireProjectAccess } from "./projectAccess.service.js";
import { AppError } from "../../utils/AppError.js";
import { buildPageMeta } from "../../utils/pagination.js";

/**
 * Add a comment to an active visible task inside an accessible project.
 * Client comments are always visibility="client".
 */
export const addComment = async (taskId, actor, { message, visibility }) => {
    const task = await taskRepo.findActiveById(taskId);
    if (!task) throw new AppError("Task not found", 404);

    const { project, membership } = await requireProjectAccess(task.project, actor);
    if (!canAddComment(actor, project, membership, task)) {
        throw new AppError("Not authorized", 403);
    }

    const clientActor = isClientActor(actor);
    const authorFields = buildActorFields(actor, {
        typeField: "authorType",
        staffField: "user",
        clientField: "client",
    });

    const comment = await taskCommentRepo.create({
        task: task._id,
        project: project._id,
        ...authorFields,
        message,
        visibility: clientActor ? VISIBILITY.CLIENT : visibility || VISIBILITY.INTERNAL,
    });
    await comment.populate([
        { path: "user", select: "name employeeId profilePhoto" },
        { path: "client", select: "name company email" },
    ]);
    return comment;
};

/**
 * List paginated comments for a task (enforces visibility="client" for clients).
 */
export const getComments = async (taskId, actor, { page, limit }) => {
    const task = await taskRepo.findActiveById(taskId);
    if (!task) throw new AppError("Task not found", 404);

    const { project, membership } = await requireProjectAccess(task.project, actor);
    if (!canViewTask(actor, project, membership, task)) {
        throw new AppError("Task not found", 404);
    }

    const extraFilter = isClientActor(actor) ? { visibility: VISIBILITY.CLIENT } : {};
    const skip = (page - 1) * limit;
    const [comments, total] = await Promise.all([
        taskCommentRepo.findActiveByTask(task._id, { skip, limit, extraFilter }),
        taskCommentRepo.countActiveByTask(task._id, extraFilter),
    ]);

    return {
        comments,
        ...buildPageMeta(total, page, limit),
    };
};

/**
 * Soft-delete a comment.
 */
export const deleteComment = async (taskId, commentId, actor) => {
    const task = await taskRepo.findActiveById(taskId);
    if (!task) throw new AppError("Task not found", 404);

    const { project, membership } = await requireProjectAccess(task.project, actor);
    if (!canViewTask(actor, project, membership, task)) {
        throw new AppError("Task not found", 404);
    }

    const comment = await taskCommentRepo.findActiveByIdAndTask(commentId, task._id);
    if (!comment) throw new AppError("Comment not found", 404);

    if (!canDeleteComment(actor, project, membership, comment)) {
        throw new AppError("Not authorized", 403);
    }

    await taskCommentRepo.softDelete(comment);
};
