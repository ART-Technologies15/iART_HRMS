import { isAdmin, isAdminOrHr, isHr } from "../constants/roles.js";

/**
 * Authorization policies for Auth, User Profile, and KYC Verification.
 * Mirrors exact existing production rules verbatim.
 */

export const canViewFullUserFields = (user) => isAdminOrHr(user);

export const canViewFullPhoneBookFields = (user) =>
    isAdminOrHr(user, { caseInsensitive: true });

export const canUpdateUserProfile = (actor, targetUserId) =>
    isAdminOrHr(actor) || String(actor?._id) === String(targetUserId);

export const isHrTargetingAdmin = (actor, targetUser) =>
    isHr(actor) && targetUser?.role === "admin";

export const shouldIdentityChangesGoToPending = (actor, targetUserId) =>
    String(actor?._id) === String(targetUserId) && !isAdmin(actor);
