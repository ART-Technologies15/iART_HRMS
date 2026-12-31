import { isAdmin } from "../../constants/roles.js";

/**
 * Authorization helpers for anonymous employee feedback and comments.
 */

export const canRemoveFeedback = (user) => Boolean(isAdmin(user) || user?.employeeId);

export const buildFeedbackRemovalFilter = (id, user) => {
    const filter = { _id: id, isRemoved: false };
    if (!isAdmin(user)) {
        filter.employeeId = user.employeeId;
    }
    return filter;
};

export const buildCommentRemovalMatch = (commentObjectId, user) => {
    const match = { _id: commentObjectId, isRemoved: false };
    if (!isAdmin(user)) {
        match.employeeId = user.employeeId;
    }
    return match;
};
