import {
    ACTIVITY_ACTIONS,
    VISIBILITY,
} from "../../constants/project-management/projectConstants.js";
import {
    buildActorFields,
    isClientActor,
} from "../../policies/project-management/project.policy.js";
import {
    canAssignTask,
    canUnassignTask,
    canViewTask,
} from "../../policies/project-management/task.policy.js";
import * as taskRepo from "../../repositories/project-management/task.repository.js";
import * as taskAssignmentRepo from "../../repositories/project-management/taskAssignment.repository.js";
import * as activityService from "./activity.service.js";
import { getEligibleUserIds, requireProjectAccess } from "./projectAccess.service.js";
import { AppError } from "../../utils/AppError.js";

export const formatAssignees = (rows = []) =>
    rows.map((a) => ({
        user: a.user,
        assignedByType: a.assignedByType || "staff",
        assignedBy: a.assignedBy || null,
        assignedByClient: a.assignedByClient || null,
        assignedAt: a.assignedAt,
    }));

/**
 * Assign one or more eligible project members (or admins, when assigned by a client).
 * When a client assigns a task, that task becomes visible to the client.
 */
export const assignTaskUsers = async (taskId, actor, userIds) => {
    const task = await taskRepo.findActiveById(taskId);
    if (!task) throw new AppError("Task not found", 404);

    const { project, membership } = await requireProjectAccess(task.project, actor);
    if (!canAssignTask(actor, project, membership, task)) {
        throw new AppError("Not authorized to assign users", 403);
    }

    const clientActor = isClientActor(actor);
    const validIds = await getEligibleUserIds(project, userIds, {
        includeAdmins: clientActor,
    });
    if (validIds.length !== userIds.length) {
        throw new AppError("Some users are not eligible members of this project", 400);
    }

    if (clientActor && task.visibility !== VISIBILITY.CLIENT) {
        task.visibility = VISIBILITY.CLIENT;
        await task.save();
    }

    const existingActive = await taskAssignmentRepo.findActiveByTask(task._id);
    const activeSet = new Set(existingActive.map((a) => String(a.user)));
    const newlyAdded = validIds.filter((uid) => !activeSet.has(uid));

    const assignmentActorFields = buildActorFields(actor, {
        typeField: "assignedByType",
        staffField: "assignedBy",
        clientField: "assignedByClient",
    });
    await taskAssignmentRepo.bulkUpsertActive(
        task._id,
        project._id,
        validIds,
        clientActor ? null : actor._id,
        assignmentActorFields
    );

    if (newlyAdded.length > 0) {
        const activityActorFields = buildActorFields(actor, {
            typeField: "actorType",
            staffField: "actor",
            clientField: "actorClient",
        });
        await activityService.logActivities(
            newlyAdded.map((uid) => ({
                project: project._id,
                task: task._id,
                entityType: "task",
                entityId: task._id,
                action: ACTIVITY_ACTIONS.TASK_ASSIGNED,
                ...activityActorFields,
                meta: { assignee: uid },
            }))
        );
    }

    const updated = await taskAssignmentRepo.findActiveByTask(task._id, {
        populateUsers: true,
    });
    return formatAssignees(updated);
};

export const unassignTaskUser = async (taskId, targetUserId, actor) => {
    const task = await taskRepo.findActiveById(taskId);
    if (!task) throw new AppError("Task not found", 404);

    const { project, membership } = await requireProjectAccess(task.project, actor);
    if (!canViewTask(actor, project, membership, task)) {
        throw new AppError("Task not found", 404);
    }

    const existingRows = await taskAssignmentRepo.findActiveByTask(task._id);
    const targetRow = existingRows.find((a) => String(a.user) === String(targetUserId));
    if (!targetRow) {
        throw new AppError("Assignment not found", 404);
    }

    if (!canUnassignTask(actor, project, membership, targetRow)) {
        throw new AppError("Not authorized to unassign this user", 403);
    }

    await taskAssignmentRepo.deactivateOne(
        task._id,
        targetUserId,
        isClientActor(actor) ? null : actor._id
    );

    const activityActorFields = buildActorFields(actor, {
        typeField: "actorType",
        staffField: "actor",
        clientField: "actorClient",
    });
    await activityService.logActivity({
        project: project._id,
        task: task._id,
        entityType: "task",
        entityId: task._id,
        action: ACTIVITY_ACTIONS.TASK_UNASSIGNED,
        ...activityActorFields,
        meta: { assignee: targetUserId },
    });

    const updated = await taskAssignmentRepo.findActiveByTask(task._id, {
        populateUsers: true,
    });
    return formatAssignees(updated);
};

export const syncTaskAssignees = async (task, project, membership, actor, nextUserIds) => {
    const clientActor = isClientActor(actor);
    const validIds = await getEligibleUserIds(project, nextUserIds, {
        includeAdmins: clientActor,
    });
    if (validIds.length !== nextUserIds.length) {
        throw new AppError("Some assignees are not eligible members of this project", 400);
    }

    const currentRows = await taskAssignmentRepo.findActiveByTask(task._id);
    const currentSet = new Set(currentRows.map((a) => String(a.user)));
    const nextSet = new Set(validIds);

    const toAdd = validIds.filter((uid) => !currentSet.has(uid));
    const toRemoveRows = currentRows.filter((a) => !nextSet.has(String(a.user)));

    if (toAdd.length > 0 && !canAssignTask(actor, project, membership, task)) {
        throw new AppError("Not authorized to assign users", 403);
    }
    for (const row of toRemoveRows) {
        if (!canUnassignTask(actor, project, membership, row)) {
            throw new AppError("Not authorized to unassign one or more users", 403);
        }
    }

    if (toAdd.length > 0) {
        const assignmentActorFields = buildActorFields(actor, {
            typeField: "assignedByType",
            staffField: "assignedBy",
            clientField: "assignedByClient",
        });
        await taskAssignmentRepo.bulkUpsertActive(
            task._id,
            project._id,
            toAdd,
            clientActor ? null : actor._id,
            assignmentActorFields
        );
    }
    const toRemoveIds = toRemoveRows.map((r) => String(r.user));
    if (toRemoveIds.length > 0) {
        await taskAssignmentRepo.deactivateMultipleForTask(
            task._id,
            toRemoveIds,
            clientActor ? null : actor._id
        );
    }

    const activityActorFields = buildActorFields(actor, {
        typeField: "actorType",
        staffField: "actor",
        clientField: "actorClient",
    });
    const activities = [
        ...toAdd.map((uid) => ({
            project: project._id,
            task: task._id,
            entityType: "task",
            entityId: task._id,
            action: ACTIVITY_ACTIONS.TASK_ASSIGNED,
            ...activityActorFields,
            meta: { assignee: uid },
        })),
        ...toRemoveIds.map((uid) => ({
            project: project._id,
            task: task._id,
            entityType: "task",
            entityId: task._id,
            action: ACTIVITY_ACTIONS.TASK_UNASSIGNED,
            ...activityActorFields,
            meta: { assignee: uid },
        })),
    ];
    if (activities.length > 0) {
        await activityService.logActivities(activities);
    }
};

export const deactivateProjectMemberAssignments = async (projectId, userIds, actorId) => {
    const ids = Array.isArray(userIds) ? userIds : [userIds];
    if (!ids.length) return 0;

    const affectedRows = [];
    for (const uid of ids) {
        const rows = await taskAssignmentRepo.findActiveByProjectAndUser(projectId, uid);
        affectedRows.push(...rows);
    }

    if (!affectedRows.length) return 0;

    await taskAssignmentRepo.deactivateForProjectUsers(projectId, ids, actorId);

    await activityService.logActivities(
        affectedRows.map((row) => ({
            project: projectId,
            task: row.task,
            entityType: "task",
            entityId: row.task,
            action: ACTIVITY_ACTIONS.TASK_UNASSIGNED,
            actorType: "staff",
            actor: actorId,
            actorClient: null,
            meta: {
                assignee: String(row.user),
                reason: "member_removed",
            },
        }))
    );

    return affectedRows.length;
};
