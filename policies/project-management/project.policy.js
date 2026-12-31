import {
    ACTOR_TYPES,
    FULL_ACCESS_ROLES,
    VISIBILITY,
} from "../../constants/project-management/projectConstants.js";

/**
 * Extract string ID from either a raw ObjectId/string or a populated subdoc.
 */
export const extractId = (value) => {
    if (!value) return null;
    if (typeof value === "object" && "_id" in value && value._id) {
        return String(value._id);
    }
    return String(value);
};

export const isClientActor = (actor) =>
    Boolean(actor && actor.actorType === ACTOR_TYPES.CLIENT);

export const getActorType = (actor) =>
    isClientActor(actor) ? ACTOR_TYPES.CLIENT : ACTOR_TYPES.STAFF;

/**
 * Build actor reference fields matching Task/TaskAssignment/TaskComment/ProjectFile/Activity.
 */
export const buildActorFields = (actor, { typeField, staffField, clientField }) => {
    if (isClientActor(actor)) {
        return {
            [typeField]: ACTOR_TYPES.CLIENT,
            [staffField]: null,
            [clientField]: actor._id,
        };
    }
    return {
        [typeField]: ACTOR_TYPES.STAFF,
        [staffField]: actor._id,
        [clientField]: null,
    };
};

/**
 * Whether an actor is allowed to see a record with the given visibility.
 */
export const canSeeVisibility = (actor, visibility = VISIBILITY.INTERNAL) => {
    if (!actor) return false;
    if (isClientActor(actor)) return visibility === VISIBILITY.CLIENT;
    return true;
};

/**
 * System-wide project full access (admin, hr staff only — never clients).
 */
export const hasFullAccess = (user) =>
    Boolean(user && !isClientActor(user) && FULL_ACCESS_ROLES.includes(user.role));

/**
 * Whether the user is admin/hr, the project's manager, or an active project lead.
 */
export const isManagerOrLead = (user, project, membership = null) => {
    if (!user || !project || isClientActor(user)) return false;
    if (hasFullAccess(user)) return true;

    const managerId = extractId(project.manager);
    if (managerId && managerId === String(user._id)) return true;

    return Boolean(membership && membership.status === "active" && membership.role === "lead");
};

/**
 * Whether the actor can access/view this project.
 *  - Clients: ONLY projects whose `client` field equals their own _id.
 *  - Staff:   admin/hr, manager, active lead, assignmentType==="all", or active member.
 */
export const canViewProject = (actor, project, membership = null) => {
    if (!actor || !project) return false;
    if (isClientActor(actor)) {
        const projectClientId = extractId(project.client);
        return Boolean(projectClientId && projectClientId === String(actor._id));
    }
    if (isManagerOrLead(actor, project, membership)) return true;
    if (project.assignmentType === "all") return true;
    return Boolean(membership && membership.status === "active");
};

/**
 * Whether the actor can edit project settings or manage project members.
 */
export const canManageProject = (actor, project, membership = null) =>
    isManagerOrLead(actor, project, membership);

/**
 * Whether the actor can create or archive projects (admin / hr staff only).
 */
export const canCreateOrArchiveProject = (actor) => hasFullAccess(actor);
