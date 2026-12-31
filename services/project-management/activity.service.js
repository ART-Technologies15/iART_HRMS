import * as activityRepo from "../../repositories/project-management/activity.repository.js";
import * as taskRepo from "../../repositories/project-management/task.repository.js";
import { canViewTask } from "../../policies/project-management/task.policy.js";
import { requireProjectAccess } from "./projectAccess.service.js";
import { buildPageMeta } from "../../utils/pagination.js";
import { AppError } from "../../utils/AppError.js";

/**
 * Record a single activity entry without ever blocking or failing the caller.
 */
export const logActivity = async (entry) => {
    try {
        await activityRepo.create({
            project: entry.project || null,
            task: entry.task || null,
            entityType: entry.entityType,
            entityId: entry.entityId,
            action: entry.action,
            actorType: entry.actorType || "staff",
            actor: entry.actor ?? null,
            actorClient: entry.actorClient ?? null,
            meta: entry.meta || {},
        });
    } catch (err) {
        console.error("[activity.service] Failed to log activity:", err);
    }
};

/**
 * Record multiple activity entries without blocking the caller.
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
                actorType: entry.actorType || "staff",
                actor: entry.actor ?? null,
                actorClient: entry.actorClient ?? null,
                meta: entry.meta || {},
            }))
        );
    } catch (err) {
        console.error("[activity.service] Failed to batch log activities:", err);
    }
};

/**
 * Fetch paginated activity timeline for a task (enforces task visibility).
 */
export const getTaskActivity = async (taskId, actor, { page, limit }) => {
    const task = await taskRepo.findActiveById(taskId);
    if (!task) throw new AppError("Task not found", 404);

    const { project, membership } = await requireProjectAccess(task.project, actor);
    if (!canViewTask(actor, project, membership, task)) {
        throw new AppError("Task not found", 404);
    }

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
