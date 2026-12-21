import * as activityRepo from "../repositories/activity.repository.js";
import * as taskRepo from "../repositories/task.repository.js";
import { requireProjectAccess } from "./projectAccess.service.js";
import { buildPageMeta } from "../utils/pagination.js";
import { AppError } from "../utils/AppError.js";

/**
 * Record a single activity entry without ever blocking or failing the caller.
 *
 * @param {{ project?: unknown, task?: unknown, entityType: string, entityId: unknown, action: string, actor: unknown, meta?: Record<string, unknown> }} entry
 */
export const logActivity = async (entry) => {
    try {
        await activityRepo.create({
            project: entry.project || null,
            task: entry.task || null,
            entityType: entry.entityType,
            entityId: entry.entityId,
            action: entry.action,
            actor: entry.actor,
            meta: entry.meta || {},
        });
    } catch (err) {
        console.error("[activity.service] Failed to log activity:", err);
    }
};

/**
 * Record multiple activity entries without blocking the caller.
 *
 * @param {Array<object>} entries
 */
export const logActivities = async (entries) => {
    if (!entries?.length) return;
    try {
        await activityRepo.insertMany(
            entries.map((entry) => ({
                project: entry.project || null,
                task: entry.task || null,
                entityType: entry.entityType,
                entityId: entry.entityId,
                action: entry.action,
                actor: entry.actor,
                meta: entry.meta || {},
            }))
        );
    } catch (err) {
        console.error("[activity.service] Failed to batch log activities:", err);
    }
};

/**
 * Fetch paginated activity timeline for a task (requires project view access).
 *
 * @param {string} taskId
 * @param {object} user
 * @param {{ page: number, limit: number }} pagination
 */
export const getTaskActivity = async (taskId, user, { page, limit }) => {
    const task = await taskRepo.findActiveById(taskId);
    if (!task) throw new AppError("Task not found", 404);

    await requireProjectAccess(task.project, user);

    const skip = (page - 1) * limit;
    const [activities, total] = await Promise.all([
        activityRepo.findByTask(task._id, { skip, limit }),
        activityRepo.countByTask(task._id),
    ]);

    return {
        activities,
        ...buildPageMeta(total, page, limit),
    };
};
