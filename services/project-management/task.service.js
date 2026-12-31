import {
    ACTIVITY_ACTIONS,
    FALLBACK_STATUS_KEY,
    REOPEN_FALLBACK_STATUS_KEY,
    VISIBILITY,
} from "../../constants/project-management/projectConstants.js";
import {
    buildActorFields,
    isClientActor,
} from "../../policies/project-management/project.policy.js";
import {
    canChangeTaskStatus,
    canCreateTask,
    canDeleteTask,
    canEditTask,
    canViewTask,
    computeTaskPermissions,
} from "../../policies/project-management/task.policy.js";
import * as projectStatusRepo from "../../repositories/project-management/projectStatus.repository.js";
import * as taskRepo from "../../repositories/project-management/task.repository.js";
import * as taskAssignmentRepo from "../../repositories/project-management/taskAssignment.repository.js";
import * as taskCommentRepo from "../../repositories/project-management/taskComment.repository.js";
import * as activityService from "./activity.service.js";
import { getEligibleUserIds, requireProjectAccess } from "./projectAccess.service.js";
import * as projectStatusService from "./projectStatus.service.js";
import * as taskAssignmentService from "./taskAssignment.service.js";
import { AppError } from "../../utils/AppError.js";

/**
 * Enforce single-level subtask nesting inside a project.
 */
export const validateParentTask = async (projectId, parentId, taskId = null) => {
    if (taskId && String(taskId) === String(parentId)) {
        throw new AppError("A task cannot be its own parent", 400);
    }

    const parent = await taskRepo.findOneActive(
        { _id: parentId, project: projectId },
        "parentTask"
    );
    if (!parent) {
        throw new AppError("Parent task not found in this project", 400);
    }
    if (parent.parentTask) {
        throw new AppError(
            "Subtasks cannot have their own subtasks (only one level allowed)",
            400
        );
    }

    if (taskId && (await taskRepo.existsActive({ parentTask: taskId }))) {
        throw new AppError(
            "This task has subtasks, so it cannot become a subtask",
            400
        );
    }
};

/**
 * Create a task inside an accessible project. Any project member may create
 * tasks and assign them to any eligible project member.
 */
export const createTask = async (projectId, user, payload) => {
    const { project, membership } = await requireProjectAccess(projectId, user);
    if (!canCreateTask(user, project, membership)) {
        throw new AppError("Not authorized to create tasks in this project", 403);
    }

    await projectStatusService.ensureDefaultStatuses(project._id, project.createdBy);

    const statusKey = payload.status || FALLBACK_STATUS_KEY;
    const statusDoc = await projectStatusRepo.findActiveByKey(project._id, statusKey);
    if (!statusDoc) {
        throw new AppError("Status does not exist or was removed", 400);
    }

    if (payload.parentTask) {
        await validateParentTask(project._id, payload.parentTask);
    }

    const assigneeIds = payload.assigneeIds || [];
    const clientActor = isClientActor(user);
    if (assigneeIds.length > 0) {
        const eligible = await getEligibleUserIds(project, assigneeIds, {
            includeAdmins: clientActor,
        });
        if (eligible.length !== assigneeIds.length) {
            throw new AppError("Some assignees are not members of this project", 400);
        }
    }

    const creatorFields = buildActorFields(user, {
        typeField: "createdByType",
        staffField: "createdBy",
        clientField: "createdByClient",
    });
    const assignmentActorFields = buildActorFields(user, {
        typeField: "assignedByType",
        staffField: "assignedBy",
        clientField: "assignedByClient",
    });
    const activityActorFields = buildActorFields(user, {
        typeField: "actorType",
        staffField: "actor",
        clientField: "actorClient",
    });

    // Tasks created by a client are always visible to that client.
    const visibility = clientActor
        ? VISIBILITY.CLIENT
        : payload.visibility || VISIBILITY.INTERNAL;

    const task = await taskRepo.create({
        project: project._id,
        title: payload.title,
        description: payload.description ?? "",
        priority: payload.priority ?? "medium",
        startDate: payload.startDate ?? null,
        dueDate: payload.dueDate ?? null,
        estimatedHours: payload.estimatedHours ?? 0,
        section: payload.section ?? null,
        tags: payload.tags ?? [],
        parentTask: payload.parentTask ?? null,
        status: statusDoc.key,
        statusKind: statusDoc.kind,
        completedAt: statusDoc.kind === "done" ? new Date() : null,
        visibility,
        ...creatorFields,
    });

    if (assigneeIds.length > 0) {
        await taskAssignmentRepo.bulkUpsertActive(
            task._id,
            project._id,
            assigneeIds,
            clientActor ? null : user._id,
            assignmentActorFields
        );
    }

    const activities = [
        {
            project: project._id,
            task: task._id,
            entityType: "task",
            entityId: task._id,
            action: ACTIVITY_ACTIONS.TASK_CREATED,
            ...activityActorFields,
            meta: { title: task.title, status: task.status, visibility },
        },
        ...assigneeIds.map((uid) => ({
            project: project._id,
            task: task._id,
            entityType: "task",
            entityId: task._id,
            action: ACTIVITY_ACTIONS.TASK_ASSIGNED,
            ...activityActorFields,
            meta: { assignee: uid },
        })),
    ];
    await activityService.logActivities(activities);

    const assignees = await taskAssignmentRepo.findActiveByTask(task._id, {
        populateUsers: true,
    });

    return {
        ...task.toObject(),
        statusMeta: {
            key: statusDoc.key,
            label: statusDoc.label,
            color: statusDoc.color,
            kind: statusDoc.kind,
        },
        assignees: taskAssignmentService.formatAssignees(assignees),
    };
};

/**
 * Get full task details including status metadata, assignees, parent/subtasks,
 * comment count, and caller permissions.
 */
export const getTaskById = async (taskId, user) => {
    const task = await taskRepo.findActiveById(taskId);
    if (!task) throw new AppError("Task not found", 404);

    const { project, membership } = await requireProjectAccess(task.project, user);
    if (!canViewTask(user, project, membership, task)) {
        throw new AppError("Task not found", 404);
    }
    await projectStatusService.ensureDefaultStatuses(project._id, project.createdBy);

    const visibilityFilter = isClientActor(user) ? { visibility: VISIBILITY.CLIENT } : {};

    const [
        assignmentRows,
        activeStatuses,
        subtasks,
        parent,
        commentCount,
    ] = await Promise.all([
        taskAssignmentRepo.findActiveByTask(task._id, { populateUsers: true }),
        projectStatusRepo.findActiveByProject(project._id),
        taskRepo.findSubtasks(task._id, visibilityFilter),
        task.parentTask
            ? taskRepo
                  .findOneActive(
                      { _id: task.parentTask, ...visibilityFilter },
                      "title status statusKind visibility"
                  )
                  .lean()
            : Promise.resolve(null),
        taskCommentRepo.countActiveByTask(task._id, visibilityFilter),
        task.populate([
            { path: "project", select: "name code status" },
            { path: "createdBy", select: "name employeeId profilePhoto" },
            { path: "createdByClient", select: "name company email" },
        ]),
    ]);

    const statusMeta =
        activeStatuses.find((s) => s.key === task.status) || {
            key: task.status,
            label: task.status,
            color: "#64748b",
            kind: task.statusKind,
        };

    const subtaskSummary = {
        total: subtasks.length,
        done: subtasks.filter((s) => s.statusKind === "done").length,
    };

    const permissions = computeTaskPermissions(
        user,
        project,
        membership,
        task,
        assignmentRows
    );

    return {
        task,
        status: {
            key: statusMeta.key,
            label: statusMeta.label,
            color: statusMeta.color,
            kind: statusMeta.kind,
        },
        parent,
        subtasks,
        subtaskSummary,
        commentCount,
        assignees: taskAssignmentService.formatAssignees(assignmentRows),
        permissions,
    };
};

/**
 * Update task fields and optionally synchronize the full assignee list.
 */
export const updateTask = async (taskId, user, payload) => {
    const task = await taskRepo.findActiveById(taskId);
    if (!task) throw new AppError("Task not found", 404);

    const { project, membership } = await requireProjectAccess(task.project, user);
    const currentAssignments = await taskAssignmentRepo.findActiveByTask(task._id);

    if (!canEditTask(user, project, membership, task, currentAssignments)) {
        throw new AppError("Not authorized to edit this task", 403);
    }

    const effectiveStart =
        payload.startDate !== undefined ? payload.startDate : task.startDate;
    const effectiveDue =
        payload.dueDate !== undefined ? payload.dueDate : task.dueDate;
    if (effectiveStart && effectiveDue && effectiveDue < effectiveStart) {
        throw new AppError("dueDate cannot be earlier than startDate", 400);
    }

    if (payload.parentTask !== undefined) {
        if (payload.parentTask === null) {
            task.parentTask = null;
        } else {
            await validateParentTask(project._id, payload.parentTask, task._id);
            task.parentTask = payload.parentTask;
        }
    }

    const editableFields = [
        "title",
        "description",
        "priority",
        "startDate",
        "dueDate",
        "estimatedHours",
        "tags",
        "section",
    ];
    if (!isClientActor(user)) editableFields.push("visibility");
    const changedFields = [];
    for (const key of editableFields) {
        if (payload[key] !== undefined) {
            task[key] = payload[key];
            changedFields.push(key);
        }
    }
    if (payload.parentTask !== undefined) changedFields.push("parentTask");

    if (payload.assigneeIds !== undefined) {
        await taskAssignmentService.syncTaskAssignees(
            task,
            project,
            membership,
            user,
            payload.assigneeIds
        );
    }

    if (!isClientActor(user)) task.updatedBy = user._id;
    await task.save();

    if (changedFields.length > 0) {
        const activityActorFields = buildActorFields(user, {
            typeField: "actorType",
            staffField: "actor",
            clientField: "actorClient",
        });
        await activityService.logActivity({
            project: project._id,
            task: task._id,
            entityType: "task",
            entityId: task._id,
            action: ACTIVITY_ACTIONS.TASK_UPDATED,
            ...activityActorFields,
            meta: { fields: changedFields },
        });
    }

    const assignees = await taskAssignmentRepo.findActiveByTask(task._id, {
        populateUsers: true,
    });

    return {
        ...task.toObject(),
        assignees: taskAssignmentService.formatAssignees(assignees),
    };
};

/**
 * Change a task's status to an active status defined on its project.
 */
export const updateTaskStatus = async (taskId, user, { status, remark }) => {
    const task = await taskRepo.findActiveById(taskId);
    if (!task) throw new AppError("Task not found", 404);

    const { project, membership } = await requireProjectAccess(task.project, user);
    await projectStatusService.ensureDefaultStatuses(project._id, project.createdBy);

    const currentAssignments = await taskAssignmentRepo.findActiveByTask(task._id);
    if (!canChangeTaskStatus(user, project, membership, task, currentAssignments)) {
        throw new AppError("Not authorized to change this task's status", 403);
    }

    const statusDoc = await projectStatusRepo.findActiveByKey(project._id, status);
    if (!statusDoc) {
        throw new AppError("Status does not exist or was removed", 400);
    }

    if (task.status === statusDoc.key) {
        return {
            task,
            status: {
                key: statusDoc.key,
                label: statusDoc.label,
                color: statusDoc.color,
                kind: statusDoc.kind,
            },
        };
    }

    const from = task.status;
    const clientActor = isClientActor(user);
    const updated = await taskRepo.updateStatusWithHistory(task._id, {
        from,
        to: statusDoc.key,
        statusKind: statusDoc.kind,
        completedAt: statusDoc.kind === "done" ? new Date() : null,
        changedBy: clientActor ? null : user._id,
        remark: remark || "",
    });

    const activityActorFields = buildActorFields(user, {
        typeField: "actorType",
        staffField: "actor",
        clientField: "actorClient",
    });
    await activityService.logActivity({
        project: project._id,
        task: task._id,
        entityType: "task",
        entityId: task._id,
        action: ACTIVITY_ACTIONS.TASK_STATUS_CHANGED,
        ...activityActorFields,
        meta: {
            from,
            to: statusDoc.key,
            statusKind: statusDoc.kind,
            ...(remark ? { remark } : {}),
        },
    });

    return {
        task: updated,
        status: {
            key: statusDoc.key,
            label: statusDoc.label,
            color: statusDoc.color,
            kind: statusDoc.kind,
        },
    };
};

/**
 * Todo checkbox toggle:
 *  - Not complete -> first active `done`-kind status by order
 *  - Complete     -> previous non-done status from statusHistory if still active,
 *                    else `pending` if active, else `backlog`
 */
export const toggleTaskComplete = async (taskId, user) => {
    const task = await taskRepo.findActiveById(taskId);
    if (!task) throw new AppError("Task not found", 404);

    const { project, membership } = await requireProjectAccess(task.project, user);
    await projectStatusService.ensureDefaultStatuses(project._id, project.createdBy);

    const currentAssignments = await taskAssignmentRepo.findActiveByTask(task._id);
    if (!canChangeTaskStatus(user, project, membership, task, currentAssignments)) {
        throw new AppError("Not authorized to change this task's status", 403);
    }

    const activeStatuses = await projectStatusRepo.findActiveByProject(project._id);
    const activeByKey = new Map(activeStatuses.map((s) => [s.key, s]));

    let targetStatus = null;
    const isCurrentlyComplete = task.statusKind === "done";

    if (!isCurrentlyComplete) {
        targetStatus = activeStatuses.find((s) => s.kind === "done") || null;
        if (!targetStatus) {
            throw new AppError(
                "No active completion status is configured for this project",
                400
            );
        }
    } else {
        const history = task.statusHistory || [];
        for (let i = history.length - 1; i >= 0; i -= 1) {
            const candidate = activeByKey.get(history[i].from);
            if (candidate && candidate.kind !== "done") {
                targetStatus = candidate;
                break;
            }
        }
        if (!targetStatus) {
            targetStatus =
                activeByKey.get(REOPEN_FALLBACK_STATUS_KEY) ||
                activeByKey.get(FALLBACK_STATUS_KEY) ||
                activeStatuses.find((s) => s.kind !== "done") ||
                null;
        }
        if (!targetStatus) {
            throw new AppError("No active open status found to reopen task", 400);
        }
    }

    const from = task.status;
    const clientActor = isClientActor(user);
    const updated = await taskRepo.updateStatusWithHistory(task._id, {
        from,
        to: targetStatus.key,
        statusKind: targetStatus.kind,
        completedAt: targetStatus.kind === "done" ? new Date() : null,
        changedBy: clientActor ? null : user._id,
        remark: isCurrentlyComplete ? "Reopened task" : "Completed task",
    });

    const activityActorFields = buildActorFields(user, {
        typeField: "actorType",
        staffField: "actor",
        clientField: "actorClient",
    });
    await activityService.logActivity({
        project: project._id,
        task: task._id,
        entityType: "task",
        entityId: task._id,
        action: ACTIVITY_ACTIONS.TASK_COMPLETED_TOGGLED,
        ...activityActorFields,
        meta: {
            from,
            to: targetStatus.key,
            completed: targetStatus.kind === "done",
        },
    });

    return {
        task: updated,
        status: {
            key: targetStatus.key,
            label: targetStatus.label,
            color: targetStatus.color,
            kind: targetStatus.kind,
        },
    };
};

/**
 * Soft-archive a task and all of its subtasks.
 */
export const deleteTask = async (taskId, user) => {
    const task = await taskRepo.findActiveById(taskId);
    if (!task) throw new AppError("Task not found", 404);

    const { project, membership } = await requireProjectAccess(task.project, user);
    if (!canDeleteTask(user, project, membership, task)) {
        throw new AppError("Not authorized to delete this task", 403);
    }

    await taskRepo.archiveTaskAndSubtasks(task, user._id);

    await activityService.logActivity({
        project: project._id,
        task: task._id,
        entityType: "task",
        entityId: task._id,
        action: ACTIVITY_ACTIONS.TASK_DELETED,
        actor: user._id,
        meta: { title: task.title },
    });
};
