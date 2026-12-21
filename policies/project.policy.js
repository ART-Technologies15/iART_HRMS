import { FULL_ACCESS_ROLES } from "../constants/projectConstants.js";

/**
 * Extract string ID from either a raw ObjectId/string or a populated subdoc.
 *
 * @param {unknown} value
 * @returns {string | null}
 */
export const extractId = (value) => {
    if (!value) return null;
    if (typeof value === "object" && "_id" in value && value._id) {
        return String(value._id);
    }
    return String(value);
};

/**
 * System-wide project full access (admin, hr).
 *
 * @param {{ role?: string }} user
 * @returns {boolean}
 */
export const hasFullAccess = (user) =>
    Boolean(user && FULL_ACCESS_ROLES.includes(user.role));

/**
 * Whether the user is admin/hr, the project's manager, or an active project lead.
 *
 * @param {{ _id: unknown, role?: string }} user
 * @param {{ manager?: unknown }} project
 * @param {{ role?: string, status?: string } | null} [membership=null]
 * @returns {boolean}
 */
export const isManagerOrLead = (user, project, membership = null) => {
    if (!user || !project) return false;
    if (hasFullAccess(user)) return true;

    const managerId = extractId(project.manager);
    if (managerId && managerId === String(user._id)) return true;

    return Boolean(membership && membership.status === "active" && membership.role === "lead");
};

/**
 * Whether the user can access/participate in this project as a member.
 *
 * @param {{ _id: unknown, role?: string }} user
 * @param {{ manager?: unknown, assignmentType?: string }} project
 * @param {{ role?: string, status?: string } | null} [membership=null]
 * @returns {boolean}
 */
export const canViewProject = (user, project, membership = null) => {
    if (!user || !project) return false;
    if (isManagerOrLead(user, project, membership)) return true;
    if (project.assignmentType === "all") return true;
    return Boolean(membership && membership.status === "active");
};

/**
 * Whether the user can edit project settings or manage project members.
 *
 * @param {{ _id: unknown, role?: string }} user
 * @param {{ manager?: unknown }} project
 * @param {{ role?: string, status?: string } | null} [membership=null]
 * @returns {boolean}
 */
export const canManageProject = (user, project, membership = null) =>
    isManagerOrLead(user, project, membership);

/**
 * Whether the user can create or archive projects (admin / hr only).
 *
 * @param {{ role?: string }} user
 * @returns {boolean}
 */
export const canCreateOrArchiveProject = (user) => hasFullAccess(user);
