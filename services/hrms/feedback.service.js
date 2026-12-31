import mongoose from "mongoose";
import * as feedbackRepo from "../../repositories/hrms/feedback.repository.js";
import {
    buildCommentRemovalMatch,
    buildFeedbackRemovalFilter,
    canRemoveFeedback,
} from "../../policies/hrms/feedback.policy.js";
import { buildPaginationMeta } from "../../utils/pagination.js";
import { isValidObjectId } from "../../utils/request.js";
import { AppError } from "../../utils/AppError.js";

// Keep in sync with models/Feedback.js and FeedbackModal.jsx
const MIN_LENGTH = 4;
const MIN_COMMENT = 2;
const MAX_COMMENT = 500;
const MAX_COMMENTS_PER_POST = 200;

// Only these fields ever leave the server. No employeeId of author or reactors.
const toPublic = (doc, myEmployeeId) => ({
    _id: doc._id,
    category: doc.category,
    message: doc.message,
    isMine: Boolean(myEmployeeId) && doc.employeeId === myEmployeeId,
    isEdited: Boolean(doc.isEdited),
    commentCount: doc.commentCount || 0,
    date: doc.createdAt.toISOString().slice(0, 10),
    likes: doc.reactions.filter((r) => r.type === "like").length,
    dislikes: doc.reactions.filter((r) => r.type === "dislike").length,
    myReaction: doc.reactions.find((r) => r.employeeId === myEmployeeId)?.type || null,
});

const toPublicComment = (c, myEmployeeId) => ({
    _id: c._id,
    message: c.message,
    createdAt: c.createdAt,
    isMine: Boolean(myEmployeeId) && c.employeeId === myEmployeeId,
    likes: (c.reactions || []).filter((r) => r.type === "like").length,
    dislikes: (c.reactions || []).filter((r) => r.type === "dislike").length,
    myReaction: (c.reactions || []).find((r) => r.employeeId === myEmployeeId)?.type || null,
});

export const createFeedback = async (user, { message, category }) => {
    const { employeeId } = user;
    if (!employeeId) throw new AppError("Your account has no employee ID", 400);
    if (typeof message !== "string" || message.trim().length < MIN_LENGTH) {
        throw new AppError(`Please write at least ${MIN_LENGTH} characters`, 400);
    }

    const doc = await feedbackRepo.create({ employeeId, message, category });
    return toPublic(doc, employeeId);
};

export const getFeedback = async (user, queryParams = {}) => {
    const page = Math.max(1, parseInt(queryParams.page, 10) || 1);
    const limit = Math.min(50, Math.max(1, parseInt(queryParams.limit, 10) || 10));
    const query = { isRemoved: false };

    const [docs, total] = await Promise.all([
        feedbackRepo.findPaginated(query, { skip: (page - 1) * limit, limit }),
        feedbackRepo.countDocuments(query),
    ]);

    return {
        feedback: docs.map((d) => toPublic(d, user.employeeId)),
        pagination: buildPaginationMeta(total, page, limit),
    };
};

export const updateFeedback = async (user, id, { message, category }) => {
    const { employeeId } = user;
    if (!employeeId) throw new AppError("Your account has no employee ID", 400);
    if (!isValidObjectId(id)) throw new AppError("Feedback not found", 404);
    if (typeof message !== "string" || message.trim().length < MIN_LENGTH) {
        throw new AppError(`Please write at least ${MIN_LENGTH} characters`, 400);
    }

    const doc = await feedbackRepo.findOwnedForEdit(id, employeeId);
    if (!doc) throw new AppError("Feedback not found", 404);

    const previous = { message: doc.message, category: doc.category };
    doc.message = message;
    if (category) doc.category = category;

    if (doc.isModified("message") || doc.isModified("category")) {
        doc.editHistory.push({ ...previous, editedAt: new Date() });
        doc.isEdited = true;
        await doc.save();
    }

    return toPublic(doc, employeeId);
};

export const reactToFeedback = async (user, id, { type }) => {
    const { employeeId } = user;
    if (!employeeId) throw new AppError("Your account has no employee ID", 400);
    if (!isValidObjectId(id)) throw new AppError("Feedback not found", 404);
    if (![null, "like", "dislike"].includes(type)) {
        throw new AppError("Invalid reaction", 400);
    }

    const filter = { _id: id, isRemoved: false };
    const isOwnPost = await feedbackRepo.exists({ ...filter, employeeId });
    if (isOwnPost) throw new AppError("You can't react to your own post", 403);

    await feedbackRepo.updateOne(filter, { $pull: { reactions: { employeeId } } });
    if (type) {
        await feedbackRepo.updateOne(
            { ...filter, "reactions.employeeId": { $ne: employeeId } },
            { $push: { reactions: { employeeId, type } } }
        );
    }

    const doc = await feedbackRepo.findOneWithReactions(filter);
    if (!doc) throw new AppError("Feedback not found", 404);
    return toPublic(doc, employeeId);
};

export const removeFeedback = async (user, id) => {
    if (!canRemoveFeedback(user)) {
        throw new AppError("Your account has no employee ID", 400);
    }
    if (!isValidObjectId(id)) throw new AppError("Feedback not found", 404);

    const filter = buildFeedbackRemovalFilter(id, user);
    const doc = await feedbackRepo.findOneAndUpdate(filter, {
        isRemoved: true,
        removedAt: new Date(),
        removedBy: user.employeeId || null,
    });
    if (!doc) throw new AppError("Feedback not found", 404);
};

export const getComments = async (user, id) => {
    if (!isValidObjectId(id)) throw new AppError("Feedback not found", 404);

    const doc = await feedbackRepo.findLiveWithComments(id);
    if (!doc) throw new AppError("Feedback not found", 404);

    return (doc.comments || [])
        .filter((c) => !c.isRemoved)
        .map((c) => toPublicComment(c, user.employeeId));
};

export const addComment = async (user, id, body) => {
    const { employeeId } = user;
    const message = typeof body?.message === "string" ? body.message.trim() : "";

    if (!employeeId) throw new AppError("Your account has no employee ID", 400);
    if (!isValidObjectId(id)) throw new AppError("Feedback not found", 404);
    if (message.length < MIN_COMMENT || message.length > MAX_COMMENT) {
        throw new AppError(`Comment must be ${MIN_COMMENT}-${MAX_COMMENT} characters`, 400);
    }

    const now = new Date();
    const comment = {
        _id: new mongoose.Types.ObjectId(),
        employeeId,
        message,
        isRemoved: false,
        createdAt: now,
        updatedAt: now,
    };

    const result = await feedbackRepo.updateOne(
        {
            _id: id,
            isRemoved: false,
            [`comments.${MAX_COMMENTS_PER_POST - 1}`]: { $exists: false },
        },
        { $push: { comments: comment }, $inc: { commentCount: 1 } }
    );

    if (result.matchedCount === 0) {
        const exists = await feedbackRepo.exists({ _id: id, isRemoved: false });
        throw exists
            ? new AppError("This post has reached its comment limit", 400)
            : new AppError("Feedback not found", 404);
    }

    return toPublicComment(comment, employeeId);
};

export const removeComment = async (user, id, commentId) => {
    if (!canRemoveFeedback(user)) {
        throw new AppError("Your account has no employee ID", 400);
    }
    if (!isValidObjectId(id) || !isValidObjectId(commentId)) {
        throw new AppError("Comment not found", 404);
    }

    const match = buildCommentRemovalMatch(new mongoose.Types.ObjectId(commentId), user);
    const result = await feedbackRepo.updateOne(
        { _id: id, isRemoved: false, comments: { $elemMatch: match } },
        {
            $set: {
                "comments.$.isRemoved": true,
                "comments.$.removedAt": new Date(),
                "comments.$.removedBy": user.employeeId || null,
            },
            $inc: { commentCount: -1 },
        }
    );

    if (result.modifiedCount === 0) throw new AppError("Comment not found", 404);
};

export const reactToComment = async (user, id, commentId, { type }) => {
    const { employeeId } = user;
    if (!employeeId) throw new AppError("Your account has no employee ID", 400);
    if (!isValidObjectId(id) || !isValidObjectId(commentId)) {
        throw new AppError("Comment not found", 404);
    }
    if (![null, "like", "dislike"].includes(type)) {
        throw new AppError("Invalid reaction", 400);
    }

    const cid = new mongoose.Types.ObjectId(commentId);
    const live = { _id: id, isRemoved: false };
    const arrayFilters = [{ "c._id": cid, "c.isRemoved": false }];

    const isOwnComment = await feedbackRepo.exists({
        ...live,
        comments: { $elemMatch: { _id: cid, employeeId } },
    });
    if (isOwnComment) throw new AppError("You can't react to your own comment", 403);

    const pulled = await feedbackRepo.updateOne(
        { ...live, comments: { $elemMatch: { _id: cid, isRemoved: false } } },
        { $pull: { "comments.$[c].reactions": { employeeId } } },
        { arrayFilters }
    );
    if (pulled.matchedCount === 0) throw new AppError("Comment not found", 404);

    if (type) {
        await feedbackRepo.updateOne(
            {
                ...live,
                comments: {
                    $elemMatch: {
                        _id: cid,
                        isRemoved: false,
                        "reactions.employeeId": { $ne: employeeId },
                    },
                },
            },
            { $push: { "comments.$[c].reactions": { employeeId, type } } },
            { arrayFilters }
        );
    }

    const doc = await feedbackRepo.findByIdWithComments(id);
    const comment = doc?.comments?.find((x) => String(x._id) === commentId);
    if (!comment) throw new AppError("Comment not found", 404);

    return toPublicComment(comment, employeeId);
};
