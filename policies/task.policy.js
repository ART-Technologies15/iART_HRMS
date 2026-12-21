import {
    canViewProject,
    extractId,
    isManagerOrLead,
} from "./project.policy.js";

const isAssignedToUser = (activeAssignees, userId) =>
    Array.isArray(activeAssignees) &&
    activeAssignees.some((a) => extractId(a.user) === String(userId));

/**
 * Any project member can create tasks in an accessible project.
 */
export const canCreateTask = (user, project, membership = null) =>
    canViewProject(user, project, membership);

/**
 * Any project member can assign tasks to eligible project members.
 */
export const canAssignTask = (user, project, membership = null) =>
    canViewProject(user, project, membership);

/**
 * Unassign allowed for the assigner, the assignee themselves, or manager/lead/admin/hr.
 *
 * @param {{ _id: unknown, role?: string }} user
 * @param {object} project
 * @param {object | null} membership
 * @param {{ user: unknown, assignedBy?: unknown }} assignment
 */
export const canUnassignTask = (user, project, membership, assignment) => {
    if (!canViewProject(user, project, membership) || !assignment) return false;
    if (isManagerOrLead(user, project, membership)) return true;

    const uid = String(user._id);
    if (extractId(assignment.assignedBy) === uid) return true;
    if (extractId(assignment.user) === uid) return true;
    return false;
};

/**
 * Change task status allowed for:
 *  - manager / lead / admin / hr
 *  - task creator
 *  - any active assignee
 *  - any project member if the task is currently unassigned
 */
export const canChangeTaskStatus = (user, project, membership, task, activeAssignees = []) => {
    if (!canViewProject(user, project, membership) || !task) return false;
    if (isManagerOrLead(user, project, membership)) return true;

    const uid = String(user._id);
    if (extractId(task.createdBy) === uid) return true;
    if (!activeAssignees || activeAssignees.length === 0) return true;
    return isAssignedToUser(activeAssignees, uid);
};

/**
 * Edit task fields allowed for creator, active assignee, or manager/lead/admin/hr.
 */
export const canEditTask = (user, project, membership, task, activeAssignees = []) => {
    if (!canViewProject(user, project, membership) || !task) return false;
    if (isManagerOrLead(user, project, membership)) return true;

    const uid = String(user._id);
    if (extractId(task.createdBy) === uid) return true;
    return isAssignedToUser(activeAssignees, uid);
};

/**
 * Delete (archive) task allowed for creator or manager/lead/admin/hr.
 */
export const canDeleteTask = (user, project, membership, task) => {
    if (!canViewProject(user, project, membership) || !task) return false;
    if (isManagerOrLead(user, project, membership)) return true;
    return extractId(task.createdBy) === String(user._id);
};

/**
 * Any project member can add a comment.
 */
export const canAddComment = (user, project, membership = null) =>
    canViewProject(user, project, membership);

/**
 * Delete comment allowed for comment owner or manager/lead/admin/hr.
 */
export const canDeleteComment = (user, project, membership, comment) => {
    if (!canViewProject(user, project, membership) || !comment) return false;
    if (isManagerOrLead(user, project, membership)) return true;
    return extractId(comment.user) === String(user._id);
};

/**
 * Compute all UI action permission flags for a task without any DB calls.
 */
export const computeTaskPermissions = (user, project, membership, task, activeAssignees = []) => ({
    canEdit: canEditTask(user, project, membership, task, activeAssignees),
    canChangeStatus: canChangeTaskStatus(user, project, membership, task, activeAssignees),
    canAssign: canAssignTask(user, project, membership),
    canDelete: canDeleteTask(user, project, membership, task),
});
