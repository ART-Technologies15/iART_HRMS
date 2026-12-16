import mongoose from "mongoose";
import Feedback from "../models/Feedback.js";

// Keep in sync with minlength in models/Feedback.js and the check in FeedbackModal.jsx
const MIN_LENGTH = 4;

// Comments: keep in sync with models/Feedback.js and the frontend input
const MIN_COMMENT = 2;
const MAX_COMMENT = 500;
const MAX_COMMENTS_PER_POST = 200; // comments are embedded in the post, so cap them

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

// Never includes the commenter's employeeId
const toPublicComment = (c, myEmployeeId) => ({
    _id: c._id,
    message: c.message,
    createdAt: c.createdAt,
    isMine: Boolean(myEmployeeId) && c.employeeId === myEmployeeId,
    likes: (c.reactions || []).filter((r) => r.type === "like").length,
    dislikes: (c.reactions || []).filter((r) => r.type === "dislike").length,
    myReaction: (c.reactions || []).find((r) => r.employeeId === myEmployeeId)?.type || null,
});

const fail = (res, status, message) => res.status(status).json({ success: false, message });

export const createFeedback = async (req, res) => {
    try {
        const { employeeId } = req.user;
        const { message, category } = req.body;

        if (!employeeId) return fail(res, 400, "Your account has no employee ID");
        if (typeof message !== "string" || message.trim().length < MIN_LENGTH) {
            return fail(res, 400, `Please write at least ${MIN_LENGTH} characters`);
        }

        // Pick fields explicitly so nobody can set employeeId or reactions from the body
        const doc = await Feedback.create({ employeeId, message, category });

        res.status(201).json({ success: true, feedback: toPublic(doc, employeeId) });
    } catch (err) {
        if (err.name === "ValidationError") return fail(res, 400, "Invalid feedback");
        console.error("Error creating feedback:", err.message);
        fail(res, 500, "Unable to submit feedback");
    }
};

export const getFeedback = async (req, res) => {
    try {
        const page = Math.max(1, parseInt(req.query.page, 10) || 1);
        const limit = Math.min(50, Math.max(1, parseInt(req.query.limit, 10) || 10));
        const query = { isRemoved: false };

        const [docs, total] = await Promise.all([
            Feedback.find(query)
                .select("+reactions +employeeId")
                .sort({ createdAt: -1 })
                .skip((page - 1) * limit)
                .limit(limit)
                .lean(),
            Feedback.countDocuments(query),
        ]);

        res.json({
            success: true,
            feedback: docs.map((d) => toPublic(d, req.user.employeeId)),
            pagination: { total, page, limit, totalPages: Math.ceil(total / limit) },
        });
    } catch (err) {
        console.error("Error fetching feedback:", err.message);
        fail(res, 500, "Unable to load feedback");
    }
};

// Only the author can edit their own post
export const updateFeedback = async (req, res) => {
    try {
        const { id } = req.params;
        const { message, category } = req.body;
        const { employeeId } = req.user;

        if (!employeeId) return fail(res, 400, "Your account has no employee ID");
        if (!mongoose.isValidObjectId(id)) return fail(res, 404, "Feedback not found");
        if (typeof message !== "string" || message.trim().length < MIN_LENGTH) {
            return fail(res, 400, `Please write at least ${MIN_LENGTH} characters`);
        }

        const doc = await Feedback.findOne({ _id: id, employeeId, isRemoved: false })
            .select("+employeeId +reactions +editHistory");
        if (!doc) return fail(res, 404, "Feedback not found");

        const previous = { message: doc.message, category: doc.category };
        doc.message = message;
        if (category) doc.category = category;

        if (doc.isModified("message") || doc.isModified("category")) {
            doc.editHistory.push({ ...previous, editedAt: new Date() });
            doc.isEdited = true;
            await doc.save();
        }

        res.json({ success: true, feedback: toPublic(doc, employeeId) });
    } catch (err) {
        if (err.name === "ValidationError") return fail(res, 400, "Invalid feedback");
        console.error("Error updating feedback:", err.message);
        fail(res, 500, "Unable to update feedback");
    }
};

// Body: { type: "like" | "dislike" | null }. null removes your reaction.
export const reactToFeedback = async (req, res) => {
    try {
        const { id } = req.params;
        const { type } = req.body;
        const { employeeId } = req.user;

        if (!employeeId) return fail(res, 400, "Your account has no employee ID");
        if (!mongoose.isValidObjectId(id)) return fail(res, 404, "Feedback not found");
        if (![null, "like", "dislike"].includes(type)) return fail(res, 400, "Invalid reaction");

        const filter = { _id: id, isRemoved: false };

        // Authors can't react to their own post
        const isOwnPost = await Feedback.exists({ ...filter, employeeId });
        if (isOwnPost) return fail(res, 403, "You can't react to your own post");

        await Feedback.updateOne(filter, { $pull: { reactions: { employeeId } } });
        if (type) {
            // The $ne condition keeps it to one reaction per employee
            await Feedback.updateOne(
                { ...filter, "reactions.employeeId": { $ne: employeeId } },
                { $push: { reactions: { employeeId, type } } }
            );
        }

        const doc = await Feedback.findOne(filter).select("+reactions +employeeId").lean();
        if (!doc) return fail(res, 404, "Feedback not found");

        res.json({ success: true, feedback: toPublic(doc, employeeId) });
    } catch (err) {
        console.error("Error reacting to feedback:", err.message);
        fail(res, 500, "Unable to save your reaction");
    }
};

// Hides a post but keeps it in the DB. The author or an admin can do it.
export const removeFeedback = async (req, res) => {
    try {
        const { employeeId, role } = req.user;
        const isAdmin = role === "admin";

        if (!isAdmin && !employeeId) return fail(res, 400, "Your account has no employee ID");
        if (!mongoose.isValidObjectId(req.params.id)) return fail(res, 404, "Feedback not found");

        const filter = { _id: req.params.id, isRemoved: false };
        if (!isAdmin) filter.employeeId = employeeId; // non-admins: only their own post

        const doc = await Feedback.findOneAndUpdate(filter, {
            isRemoved: true,
            removedAt: new Date(),
            removedBy: employeeId || null,
        });
        if (!doc) return fail(res, 404, "Feedback not found");

        res.json({ success: true });
    } catch (err) {
        console.error("Error removing feedback:", err.message);
        fail(res, 500, "Unable to remove feedback");
    }
};

// ======================================================
// COMMENTS (anonymous, like posts)
// ======================================================

// GET /feedback/:id/comments  (oldest first)
export const getComments = async (req, res) => {
    try {
        const { id } = req.params;
        if (!mongoose.isValidObjectId(id)) return fail(res, 404, "Feedback not found");

        const doc = await Feedback.findOne({ _id: id, isRemoved: false })
            .select("+comments")
            .lean();
        if (!doc) return fail(res, 404, "Feedback not found");

        const comments = (doc.comments || [])
            .filter((c) => !c.isRemoved)
            .map((c) => toPublicComment(c, req.user.employeeId));

        res.json({ success: true, comments });
    } catch (err) {
        console.error("Error fetching comments:", err.message);
        fail(res, 500, "Unable to load comments");
    }
};

// POST /feedback/:id/comments   body: { message }
export const addComment = async (req, res) => {
    try {
        const { id } = req.params;
        const { employeeId } = req.user;
        const message = typeof req.body.message === "string" ? req.body.message.trim() : "";

        if (!employeeId) return fail(res, 400, "Your account has no employee ID");
        if (!mongoose.isValidObjectId(id)) return fail(res, 404, "Feedback not found");
        if (message.length < MIN_COMMENT || message.length > MAX_COMMENT) {
            return fail(res, 400, `Comment must be ${MIN_COMMENT}-${MAX_COMMENT} characters`);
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

        // One atomic update: push the comment and bump the counter, unless the post is full
        const result = await Feedback.updateOne(
            {
                _id: id,
                isRemoved: false,
                [`comments.${MAX_COMMENTS_PER_POST - 1}`]: { $exists: false },
            },
            { $push: { comments: comment }, $inc: { commentCount: 1 } }
        );

        if (result.matchedCount === 0) {
            const exists = await Feedback.exists({ _id: id, isRemoved: false });
            return exists
                ? fail(res, 400, "This post has reached its comment limit")
                : fail(res, 404, "Feedback not found");
        }

        res.status(201).json({ success: true, comment: toPublicComment(comment, employeeId) });
    } catch (err) {
        console.error("Error adding comment:", err.message);
        fail(res, 500, "Unable to add comment");
    }
};

// DELETE /feedback/:id/comments/:commentId   (the comment's author, or an admin)
export const removeComment = async (req, res) => {
    try {
        const { id, commentId } = req.params;
        const { employeeId, role } = req.user;

        if (role !== "admin" && !employeeId) return fail(res, 400, "Your account has no employee ID");
        if (!mongoose.isValidObjectId(id) || !mongoose.isValidObjectId(commentId)) {
            return fail(res, 404, "Comment not found");
        }

        const match = { _id: new mongoose.Types.ObjectId(commentId), isRemoved: false };
        if (role !== "admin") match.employeeId = employeeId;

        const result = await Feedback.updateOne(
            { _id: id, isRemoved: false, comments: { $elemMatch: match } },
            {
                $set: {
                    "comments.$.isRemoved": true,
                    "comments.$.removedAt": new Date(),
                    "comments.$.removedBy": employeeId || null,
                },
                $inc: { commentCount: -1 },
            }
        );

        if (result.modifiedCount === 0) return fail(res, 404, "Comment not found");

        res.json({ success: true });
    } catch (err) {
        console.error("Error removing comment:", err.message);
        fail(res, 500, "Unable to remove comment");
    }
};

// PUT /feedback/:id/comments/:commentId/reaction   body: { type: "like" | "dislike" | null }
// null removes your reaction. Authors can't react to their own comment.
export const reactToComment = async (req, res) => {
    try {
        const { id, commentId } = req.params;
        const { type } = req.body;
        const { employeeId } = req.user;

        if (!employeeId) return fail(res, 400, "Your account has no employee ID");
        if (!mongoose.isValidObjectId(id) || !mongoose.isValidObjectId(commentId)) {
            return fail(res, 404, "Comment not found");
        }
        if (![null, "like", "dislike"].includes(type)) return fail(res, 400, "Invalid reaction");

        const cid = new mongoose.Types.ObjectId(commentId);
        const live = { _id: id, isRemoved: false };
        const arrayFilters = [{ "c._id": cid, "c.isRemoved": false }];

        const isOwnComment = await Feedback.exists({
            ...live,
            comments: { $elemMatch: { _id: cid, employeeId } },
        });
        if (isOwnComment) return fail(res, 403, "You can't react to your own comment");

        // 1) remove your old reaction (also what "type: null" does)
        const pulled = await Feedback.updateOne(
            { ...live, comments: { $elemMatch: { _id: cid, isRemoved: false } } },
            { $pull: { "comments.$[c].reactions": { employeeId } } },
            { arrayFilters }
        );
        if (pulled.matchedCount === 0) return fail(res, 404, "Comment not found");

        // 2) add the new one. The $ne condition keeps it to one reaction per employee
        if (type) {
            await Feedback.updateOne(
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

        const doc = await Feedback.findById(id).select("+comments").lean();
        const comment = doc?.comments?.find((x) => String(x._id) === commentId);
        if (!comment) return fail(res, 404, "Comment not found");

        res.json({ success: true, comment: toPublicComment(comment, employeeId) });
    } catch (err) {
        console.error("Error reacting to comment:", err.message);
        fail(res, 500, "Unable to save your reaction");
    }
};