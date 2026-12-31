import {
    STATUS_MANAGE_POLICIES,
    STATUS_MANAGE_POLICY,
} from "../../config/project-management/projectPolicy.js";
import { canViewProject, isManagerOrLead } from "./project.policy.js";

/**
 * Policy for creating, editing, reordering, and removing project task statuses.
 * This is the ONLY place in the codebase that reads STATUS_MANAGE_POLICY.
 *
 * @param {{ _id: unknown, role?: string }} user
 * @param {{ manager?: unknown, assignmentType?: string }} project
 * @param {{ role?: string, status?: string } | null} [membership=null]
 * @returns {boolean}
 */
export const canManageStatuses = (user, project, membership = null) => {
    if (STATUS_MANAGE_POLICY === STATUS_MANAGE_POLICIES.MEMBERS) {
        return canViewProject(user, project, membership);
    }
    return isManagerOrLead(user, project, membership);
};
