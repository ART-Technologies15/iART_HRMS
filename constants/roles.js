/**
 * Centralized role definitions and reusable role groups.
 * Keep in sync with the `role` enum in models/Users.js.
 */

export const ROLES = Object.freeze({
    ADMIN: "admin",
    HR: "hr",
    EMPLOYEE: "employee",
    INTERN: "intern",
    TRAINEE: "trainee",
});

export const ALL_ROLES = Object.freeze(Object.values(ROLES));
export const ADMIN_ONLY = Object.freeze([ROLES.ADMIN]);
export const ADMIN_HR_ROLES = Object.freeze([ROLES.ADMIN, ROLES.HR]);
export const NON_ADMIN_ROLES = Object.freeze(
    ALL_ROLES.filter((role) => role !== ROLES.ADMIN)
);

/**
 * Check whether a user object holds one of the allowed roles.
 *
 * @param {{ role?: string } | null | undefined} user
 * @param {readonly string[]} allowedRoles
 * @param {{ caseInsensitive?: boolean }} [options]
 * @returns {boolean}
 */
export const hasRole = (user, allowedRoles, { caseInsensitive = false } = {}) => {
    if (!user?.role || !Array.isArray(allowedRoles) || allowedRoles.length === 0) {
        return false;
    }
    if (caseInsensitive) {
        const normalized = String(user.role).toLowerCase();
        return allowedRoles.some((r) => String(r).toLowerCase() === normalized);
    }
    return allowedRoles.includes(user.role);
};

export const isAdmin = (user) => hasRole(user, ADMIN_ONLY);
export const isHr = (user) => user?.role === ROLES.HR;
export const isAdminOrHr = (user, options) => hasRole(user, ADMIN_HR_ROLES, options);
