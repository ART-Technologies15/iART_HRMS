import { ACTIVITY_ACTIONS } from "../constants/projectConstants.js";
import { canAssignTask, canUnassignTask } from "../policies/task.policy.js";
import * as taskRepo from "../repositories/task.repository.js";
import * as taskAssignmentRepo from "../repositories/taskAssignment.repository.js";
import * as activityService from "./activity.service.js";
import { getEligibleUserIds, requireProjectAccess } from "./projectAccess.service.js";
import { AppError } from "../utils/AppError.js";

/**
 * Format populated TaskAssignment rows for API responses.
 */
export const formatAssignees = (rows = []) =>
    rows.map((a) => ({
        user: a.user,
        assignedBy: a.assignedBy || null,
        assignedAt: a.assignedAt,
    }));

/**
 * Assign one or more eligible project members to a task (idempotent).
 * Any project member may assign any eligible member.
 */
export const assignTaskUsers = async (taskId, user, userIds) => {
    const task = await taskRepo.findActiveById(taskId);
    if (!task) throw new AppError("Task not found", 404);

    const { project, membership } = await requireProjectAccess(task.project, user);
    if (!canAssignTask(user, project, membership)) {
        throw new AppError("Not authorized to assign users", 403);
    }

    const validIds = await getEligibleUserIds(project, userIds);
    if (validIds.length !== userIds.length) {
        throw new AppError("Some users are not members of this project", 400);
    }

    const existingActive = await taskAssignmentRepo.findActiveByTask(task._id);
    const activeSet = new Set(existingActive.map((a) => String(a.user)));
    const newlyAdded = validIds.filter((uid) => !activeSet.has(uid));

    await taskAssignmentRepo.bulkUpsertActive(task._id, project._id, validIds, user._id);

    if (newlyAdded.length > 0) {
        await activityService.logActivities(
            newlyAdded.map((uid) => ({
                project: project._id,
                task: task._id,
                entityType: "task",
                entityId: task._id,
                action: ACTIVITY_ACTIONS.TASK_ASSIGNED,
                actor: user._id,
                meta: { assignee: uid },
            }))
        );
    }

    const updated = await taskAssignmentRepo.findActiveByTask(task._id, {
        populateUsers: true,
    });
    return formatAssignees(updated);
};

/**
 * Unassign a single user from a task.
 * Allowed for the assigner, the assignee themselves, or manager/lead/admin/hr.
 */
export const unassignTaskUser = async (taskId, targetUserId, user) => {
    const task = await taskRepo.findActiveById(taskId);
    if (!task) throw new AppError("Task not found", 404);

    const { project, membership } = await requireProjectAccess(task.project, user);

    const existingRows = await taskAssignmentRepo.findActiveByTask(task._id);
    const targetRow = existingRows.find((a) => String(a.user) === String(targetUserId));
    if (!targetRow) {
        throw new AppError("Assignment not found", 404);
    }

    if (!canUnassignTask(user, project, membership, targetRow)) {
        throw new AppError("Not authorized to unassign this user", 403);
    }

    await taskAssignmentRepo.deactivateOne(task._id, targetUserId, user._id);

    await activityService.logActivity({
        project: project._id,
        task: task._id,
        entityType: "task",
        entityId: task._id,
        action: ACTIVITY_ACTIONS.TASK_UNASSIGNED,
        actor: user._id,
        meta: { assignee: targetUserId },
    });

    const updated = await taskAssignmentRepo.findActiveByTask(task._id, {
        populateUsers: true,
    });
    return formatAssignees(updated);
};

/**
 * Synchronize task assignments to match `nextUserIds` (used on PUT /tasks/:taskId).
 */
export const syncTaskAssignees = async (task, project, membership, user, nextUserIds) => {
    const validIds = await getEligibleUserIds(project, nextUserIds);
    if (validIds.length !== nextUserIds.length) {
        throw new AppError("Some assignees are not members of this project", 400);
    }

    const currentRows = await taskAssignmentRepo.findActiveByTask(task._id);
    const currentSet = new Set(currentRows.map((a) => String(a.user)));
    const nextSet = new Set(validIds);

    const toAdd = validIds.filter((uid) => !currentSet.has(uid));
    const toRemoveRows = currentRows.filter((a) => !nextSet.has(String(a.user)));

    if (toAdd.length > 0 && !canAssignTask(user, project, membership)) {
        throw new AppError("Not authorized to assign users", 403);
    }
    for (const row of toRemoveRows) {
        if (!canUnassignTask(user, project, membership, row)) {
            throw new AppError("Not authorized to unassign one or more users", 403);
        }
    }

    if (toAdd.length > 0) {
        await taskAssignmentRepo.bulkUpsertActive(task._id, project._id, toAdd, user._id);
    }
    const toRemoveIds = toRemoveRows.map((r) => String(r.user));
    if (toRemoveIds.length > 0) {
        await taskAssignmentRepo.deactivateMultipleForTask(task._id, toRemoveIds, user._id);
    }

    const activities = [
        ...toAdd.map((uid) => ({
            project: project._id,
            task: task._id,
            entityType: "task",
            entityId: task._id,
            action: ACTIVITY_ACTIONS.TASK_ASSIGNED,
            actor: user._id,
            meta: { assignee: uid },
        })),
        ...toRemoveIds.map((uid) => ({
            project: project._id,
            task: task._id,
            entityType: "task",
            entityId: task._id,
            action: ACTIVITY_ACTIONS.TASK_UNASSIGNED,
            actor: user._id,
            meta: { assignee: uid },
        })),
    ];
    if (activities.length > 0) {
        await activityService.logActivities(activities);
    }
};

/**
 * Deactivate all active task assignments in a project for removed member(s)
 * and record TASK_UNASSIGNED activity entries.
 */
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
            actor: actorId,
            meta: {
                assignee: String(row.user),
                reason: "member_removed",
            },
        }))
    );

    return affectedRows.length;
};
