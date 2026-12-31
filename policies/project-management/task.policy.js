import {
    ACTOR_TYPES,
    VISIBILITY,
} from "../../constants/project-management/projectConstants.js";
import {
    canSeeVisibility,
    canViewProject,
    extractId,
    isClientActor,
    isManagerOrLead,
} from "./project.policy.js";

const isAssignedToUser = (activeAssignees, userId) =>
    Array.isArray(activeAssignees) &&
    activeAssignees.some((a) => extractId(a.user) === String(userId));

const isTaskOwnedByClient = (task, clientActor) =>
    Boolean(
        task &&
        isClientActor(clientActor) &&
        task.createdByType === ACTOR_TYPES.CLIENT &&
        extractId(task.createdByClient) === String(clientActor._id)
    );

export const canViewTask = (actor, project, membership, task) => {
    if (!canViewProject(actor, project, membership) || !task) return false;
    return canSeeVisibility(actor, task.visibility || VISIBILITY.INTERNAL);
};

/**
 * Project members and the project's client can create tasks.
 * (Client-created tasks are forced to visibility="client".)
 */
export const canCreateTask = (actor, project, membership = null) =>
    canViewProject(actor, project, membership);

/**
 * Project members and the project's client can assign tasks to eligible project members/admins.
 */
export const canAssignTask = (actor, project, membership = null, task = null) => {
    if (!canViewProject(actor, project, membership)) return false;
    if (task && !canSeeVisibility(actor, task.visibility || VISIBILITY.INTERNAL)) return false;
    return true;
};

/**
 * Unassign allowed for the assigner, the assignee themselves, or manager/lead/admin/hr.
 */
export const canUnassignTask = (actor, project, membership, assignment) => {
    if (!canViewProject(actor, project, membership) || !assignment) return false;
    if (isClientActor(actor)) {
        return (
            assignment.assignedByType === ACTOR_TYPES.CLIENT &&
            extractId(assignment.assignedByClient) === String(actor._id)
        );
    }
    if (isManagerOrLead(actor, project, membership)) return true;

    const uid = String(actor._id);
    if (extractId(assignment.assignedBy) === uid) return true;
    if (extractId(assignment.user) === uid) return true;
    return false;
};

export const canChangeTaskStatus = (actor, project, membership, task, activeAssignees = []) => {
    if (!canViewTask(actor, project, membership, task)) return false;
    if (isClientActor(actor)) return isTaskOwnedByClient(task, actor);
    if (isManagerOrLead(actor, project, membership)) return true;

    const uid = String(actor._id);
    if (extractId(task.createdBy) === uid) return true;
    if (!activeAssignees || activeAssignees.length === 0) return true;
    return isAssignedToUser(activeAssignees, uid);
};

export const canEditTask = (actor, project, membership, task, activeAssignees = []) => {
    if (!canViewTask(actor, project, membership, task)) return false;
    if (isClientActor(actor)) return isTaskOwnedByClient(task, actor);
    if (isManagerOrLead(actor, project, membership)) return true;

    const uid = String(actor._id);
    if (extractId(task.createdBy) === uid) return true;
    return isAssignedToUser(activeAssignees, uid);
};

export const canDeleteTask = (actor, project, membership, task) => {
    if (!canViewTask(actor, project, membership, task)) return false;
    if (isClientActor(actor)) return false;
    if (isManagerOrLead(actor, project, membership)) return true;
    return extractId(task.createdBy) === String(actor._id);
};

export const canAddComment = (actor, project, membership = null, task = null) => {
    if (!canViewProject(actor, project, membership)) return false;
    if (task && !canSeeVisibility(actor, task.visibility || VISIBILITY.INTERNAL)) return false;
    return true;
};

export const canDeleteComment = (actor, project, membership, comment) => {
    if (!canViewProject(actor, project, membership) || !comment) return false;
    if (isClientActor(actor)) {
        return (
            comment.authorType === ACTOR_TYPES.CLIENT &&
            extractId(comment.client) === String(actor._id)
        );
    }
    if (isManagerOrLead(actor, project, membership)) return true;
    return extractId(comment.user) === String(actor._id);
};

export const computeTaskPermissions = (actor, project, membership, task, activeAssignees = []) => ({
    canEdit: canEditTask(actor, project, membership, task, activeAssignees),
    canChangeStatus: canChangeTaskStatus(actor, project, membership, task, activeAssignees),
    canAssign: canAssignTask(actor, project, membership, task),
    canDelete: canDeleteTask(actor, project, membership, task),
});
