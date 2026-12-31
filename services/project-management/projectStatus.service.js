import mongoose from "mongoose";
import {
    DEFAULT_STATUS_DEFINITIONS,
    PROJECT_LIMITS,
} from "../../config/project-management/projectPolicy.js";
import {
    ACTIVITY_ACTIONS,
    DEFAULT_STATUS_COLOR,
    FALLBACK_STATUS_KEY,
} from "../../constants/project-management/projectConstants.js";
import { canManageStatuses } from "../../policies/project-management/projectStatus.policy.js";
import * as projectRepo from "../../repositories/project-management/project.repository.js";
import * as projectStatusRepo from "../../repositories/project-management/projectStatus.repository.js";
import * as taskRepo from "../../repositories/project-management/task.repository.js";
import * as activityService from "./activity.service.js";
import { requireProjectAccess } from "./projectAccess.service.js";
import { AppError } from "../../utils/AppError.js";
import { toStatusKey } from "../../utils/slug.js";

let cachedIsReplicaSet = null;

/**
 * Detect once whether the connected MongoDB deployment is a replica set
 * (required for multi-document transactions).
 */
const isReplicaSetDeployment = async () => {
    if (cachedIsReplicaSet !== null) return cachedIsReplicaSet;
    try {
        const db = mongoose.connection?.db;
        if (!db) return false;
        const info = await db.admin().command({ hello: 1 });
        cachedIsReplicaSet = Boolean(info?.setName);
    } catch {
        cachedIsReplicaSet = false;
    }
    return cachedIsReplicaSet;
};

/**
 * Seed the 5 default statuses for a newly created project.
 *
 * @param {{ _id: unknown, createdBy?: unknown }} project
 * @param {unknown} [actorId=null]
 */
export const seedDefaults = async (project, actorId = null) => {
    const creator = actorId ?? project.createdBy ?? null;
    const docs = DEFAULT_STATUS_DEFINITIONS.map((def) => ({
        project: project._id,
        key: def.key,
        label: def.label,
        kind: def.kind,
        color: def.color,
        order: def.order,
        isDefault: def.isDefault,
        isProtected: def.isProtected,
        isActive: true,
        createdBy: creator,
    }));

    return projectStatusRepo.insertMany(docs);
};

/**
 * Safety net for legacy projects that have zero statuses in ProjectStatus.
 *
 * @param {unknown} projectId
 * @param {unknown} [fallbackCreatorId=null]
 */
export const ensureDefaultStatuses = async (projectId, fallbackCreatorId = null) => {
    const existingCount = await projectStatusRepo.countByProject(projectId);
    if (existingCount > 0) return;

    let creatorId = fallbackCreatorId;
    if (creatorId === null) {
        const project = await projectRepo.findById(projectId).select("createdBy").lean();
        creatorId = project?.createdBy ?? null;
    }

    try {
        await seedDefaults({ _id: projectId, createdBy: creatorId }, creatorId);
    } catch (err) {
        // Ignore duplicate key error if a concurrent request seeded at the same moment
        if (err?.code !== 11000) throw err;
    }
};

/**
 * List statuses for a project. `includeRemoved` is honoured only when the
 * caller is permitted to manage statuses.
 */
export const listStatuses = async (projectId, user, includeRemoved = false) => {
    const { project, membership } = await requireProjectAccess(projectId, user);
    await ensureDefaultStatuses(project._id, project.createdBy);

    const canManage = canManageStatuses(user, project, membership);
    const showRemoved = Boolean(includeRemoved && canManage);

    const statuses = await projectStatusRepo.findByProject(project._id, {
        includeRemoved: showRemoved,
        populateActors: showRemoved,
    });

    return { statuses, canManage };
};

/**
 * Create a new custom status in a project. Tombstoned keys cannot be re-created.
 */
export const createStatus = async (projectId, user, { label, kind = "open", color = DEFAULT_STATUS_COLOR }) => {
    const { project, membership } = await requireProjectAccess(projectId, user);
    if (!canManageStatuses(user, project, membership)) {
        throw new AppError("Not authorized to manage project statuses", 403);
    }

    await ensureDefaultStatuses(project._id, project.createdBy);

    const key = toStatusKey(label);
    if (!key) {
        throw new AppError("Status label must contain at least one letter or number", 400);
    }

    const existing = await projectStatusRepo.findOneByKey(project._id, key);
    if (existing) {
        if (existing.isActive) {
            throw new AppError("Status already exists", 409);
        }
        throw new AppError("This status was removed earlier and cannot be added again", 409);
    }

    const activeCount = await projectStatusRepo.countActiveByProject(project._id);
    if (activeCount >= PROJECT_LIMITS.MAX_STATUSES_PER_PROJECT) {
        throw new AppError(
            `Maximum of ${PROJECT_LIMITS.MAX_STATUSES_PER_PROJECT} active statuses reached for this project`,
            400
        );
    }

    const maxOrder = await projectStatusRepo.getMaxOrder(project._id);

    let created;
    try {
        created = await projectStatusRepo.create({
            project: project._id,
            key,
            label,
            kind,
            color,
            order: maxOrder + 1,
            isDefault: false,
            isProtected: false,
            isActive: true,
            createdBy: user._id,
        });
    } catch (err) {
        if (err?.code === 11000) {
            const raceDoc = await projectStatusRepo.findOneByKey(project._id, key);
            if (raceDoc && !raceDoc.isActive) {
                throw new AppError("This status was removed earlier and cannot be added again", 409);
            }
            throw new AppError("Status already exists", 409);
        }
        throw err;
    }

    await activityService.logActivity({
        project: project._id,
        entityType: "status",
        entityId: created._id,
        action: ACTIVITY_ACTIONS.STATUS_CREATED,
        actor: user._id,
        meta: { key: created.key, label: created.label, kind: created.kind, color: created.color },
    });

    return created;
};

/**
 * Update a status's display label or color (key and kind remain immutable).
 */
export const updateStatus = async (projectId, key, user, { label, color }) => {
    const { project, membership } = await requireProjectAccess(projectId, user);
    if (!canManageStatuses(user, project, membership)) {
        throw new AppError("Not authorized to manage project statuses", 403);
    }

    await ensureDefaultStatuses(project._id, project.createdBy);

    const statusDoc = await projectStatusRepo.findOneByKey(project._id, key);
    if (!statusDoc || !statusDoc.isActive) {
        throw new AppError("Status not found", 404);
    }

    const changes = {};

    if (label !== undefined) {
        const normalizedKey = toStatusKey(label);
        if (!normalizedKey) {
            throw new AppError("Status label must contain at least one letter or number", 400);
        }
        if (normalizedKey !== statusDoc.key) {
            const conflict = await projectStatusRepo.findOneByKey(project._id, normalizedKey);
            if (conflict) {
                if (conflict.isActive) {
                    throw new AppError("Status already exists", 409);
                }
                throw new AppError(
                    "This status name conflicts with a status removed earlier",
                    409
                );
            }
        }
        if (label !== statusDoc.label) {
            changes.label = { from: statusDoc.label, to: label };
            statusDoc.label = label;
        }
    }

    if (color !== undefined && color !== statusDoc.color) {
        changes.color = { from: statusDoc.color, to: color };
        statusDoc.color = color;
    }

    if (Object.keys(changes).length > 0) {
        await statusDoc.save();
        await activityService.logActivity({
            project: project._id,
            entityType: "status",
            entityId: statusDoc._id,
            action: ACTIVITY_ACTIONS.STATUS_UPDATED,
            actor: user._id,
            meta: { key: statusDoc.key, changes },
        });
    }

    return statusDoc;
};

/**
 * Reorder all active statuses for a project. `keys` must contain the exact
 * set of currently active status keys.
 */
export const reorderStatuses = async (projectId, user, keys) => {
    const { project, membership } = await requireProjectAccess(projectId, user);
    if (!canManageStatuses(user, project, membership)) {
        throw new AppError("Not authorized to manage project statuses", 403);
    }

    await ensureDefaultStatuses(project._id, project.createdBy);

    const active = await projectStatusRepo.findActiveByProject(project._id);
    const activeKeys = new Set(active.map((s) => s.key));

    if (keys.length !== activeKeys.size || !keys.every((k) => activeKeys.has(k))) {
        throw new AppError(
            "keys must contain every active status key in the project exactly once",
            400
        );
    }

    await projectStatusRepo.bulkUpdateOrders(project._id, keys);

    await activityService.logActivity({
        project: project._id,
        entityType: "status",
        entityId: project._id,
        action: ACTIVITY_ACTIONS.STATUS_REORDERED,
        actor: user._id,
        meta: { order: keys },
    });

    return projectStatusRepo.findActiveByProject(project._id);
};

/**
 * Soft-remove a status (creating a tombstone) and automatically move all
 * active tasks in that status to `backlog`.
 */
export const removeStatus = async (projectId, key, user) => {
    const { project, membership } = await requireProjectAccess(projectId, user);
    if (!canManageStatuses(user, project, membership)) {
        throw new AppError("Not authorized to manage project statuses", 403);
    }

    await ensureDefaultStatuses(project._id, project.createdBy);

    const statusDoc = await projectStatusRepo.findOneByKey(project._id, key);
    if (!statusDoc || !statusDoc.isActive) {
        throw new AppError("Status not found", 404);
    }
    if (statusDoc.isProtected || statusDoc.key === FALLBACK_STATUS_KEY) {
        throw new AppError("Protected status 'backlog' cannot be removed", 400);
    }

    let removedDoc = null;
    let movedTasks = 0;

    const executeRemoval = async (session = null) => {
        // Step 1: mark status inactive FIRST so no new tasks can enter it
        removedDoc = await projectStatusRepo.markRemoved(project._id, key, user._id, session);
        if (!removedDoc) {
            throw new AppError("Status not found", 404);
        }
        // Step 2: move all tasks in that status to backlog
        const updateResult = await taskRepo.moveStatusToBacklog(
            project._id,
            key,
            user._id,
            session
        );
        movedTasks = updateResult?.modifiedCount || 0;
    };

    if (await isReplicaSetDeployment()) {
        const session = await mongoose.startSession();
        try {
            await session.withTransaction(async () => {
                await executeRemoval(session);
            });
        } finally {
            await session.endSession();
        }
    } else {
        await executeRemoval(null);
    }

    await activityService.logActivity({
        project: project._id,
        entityType: "status",
        entityId: removedDoc._id,
        action: ACTIVITY_ACTIONS.STATUS_REMOVED,
        actor: user._id,
        meta: {
            statusKey: key,
            label: removedDoc.label,
            movedCount: movedTasks,
        },
    });

    if (movedTasks > 0) {
        await activityService.logActivity({
            project: project._id,
            entityType: "project",
            entityId: project._id,
            action: ACTIVITY_ACTIONS.TASKS_AUTO_MOVED,
            actor: user._id,
            meta: {
                from: key,
                to: FALLBACK_STATUS_KEY,
                movedCount: movedTasks,
            },
        });
    }

    return {
        status: removedDoc,
        movedTasks,
    };
};
