import { isAdmin, isAdminOrHr } from "../../constants/roles.js";

/**
 * Authorization policies for Attendance and Regularization endpoints.
 * Mirrors exact existing production rules verbatim.
 */

export const canUpdateAttendance = (user) => isAdminOrHr(user);

export const isSelfTarget = (user, targetUserId) =>
    String(user?._id) === String(targetUserId);

export const canViewDashboardStats = (user, targetUserId) =>
    isAdmin(user) || isSelfTarget(user, targetUserId);

export const canUpdateRegularization = (user, regularization) =>
    isAdmin(user) || String(regularization?.userId) === String(user?._id);

export const canViewRegularizationById = (user, regularization) => {
    const ownerId = regularization?.userId?._id ?? regularization?.userId;
    return isAdmin(user) || String(ownerId) === String(user?._id);
};
