import mongoose from "mongoose";
import Feedback from "../models/Feedback.js";

// Keep in sync with minlength in models/Feedback.js and the check in FeedbackModal.jsx
const MIN_LENGTH = 4;

// Only these fields ever leave the server. No employeeId of author or reactors.
const toPublic = (doc, myEmployeeId) => ({
    _id: doc._id,
    category: doc.category,
    message: doc.message,
    isMine: Boolean(myEmployeeId) && doc.employeeId === myEmployeeId,
    isEdited: Boolean(doc.isEdited),
    date: doc.createdAt.toISOString().slice(0, 10),
    likes: doc.reactions.filter((r) => r.type === "like").length,
    dislikes: doc.reactions.filter((r) => r.type === "dislike").length,
    myReaction: doc.reactions.find((r) => r.employeeId === myEmployeeId)?.type || null,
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

// Admin moderation: hides the post but keeps it in the DB
export const removeFeedback = async (req, res) => {
    try {
        if (req.user.role !== "admin") return fail(res, 403, "Not allowed");
        if (!mongoose.isValidObjectId(req.params.id)) return fail(res, 404, "Feedback not found");

        const doc = await Feedback.findByIdAndUpdate(req.params.id, { isRemoved: true });
        if (!doc) return fail(res, 404, "Feedback not found");

        res.json({ success: true });
    } catch (err) {
        console.error("Error removing feedback:", err.message);
        fail(res, 500, "Unable to remove feedback");
    }
};