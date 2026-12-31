import { isAdmin } from "../../constants/roles.js";

/**
 * Authorization policies for Leave operations.
 * Mirrors exact existing production rules (admin or owner; no hr override).
 */

export const isAdminOrOwner = (user, targetUserId) =>
    isAdmin(user) || String(user?._id) === String(targetUserId);

export const isLeaveOwner = (user, leave) =>
    String(user?._id) === String(leave?.userId);
