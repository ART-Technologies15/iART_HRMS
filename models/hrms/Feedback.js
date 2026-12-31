import mongoose from "mongoose";

const reactionSchema = new mongoose.Schema(
    {
        employeeId: { type: String, required: true },
        type: { type: String, enum: ["like", "dislike"], required: true },
    },
    { _id: false }
);

// A comment on a post. Anonymous like posts: employeeId is stored but never sent to the client.
const commentSchema = new mongoose.Schema(
    {
        employeeId: { type: String, required: true, immutable: true },
        message: {
            type: String,
            required: true,
            trim: true,
            minlength: 2,
            maxlength: 500,
        },
        // Like / dislike, one per employee. employeeIds are never sent to the client.
        reactions: { type: [reactionSchema], default: [] },

        // Soft delete, so abusive comments stay in the DB for later checking
        isRemoved: { type: Boolean, default: false },
        removedAt: { type: Date, default: null },
        // employeeId of whoever removed it (the author or an admin). Never sent to the client.
        removedBy: { type: String, default: null },
    },
    { timestamps: true }
);

const feedbackSchema = new mongoose.Schema(
    {
        // Author. Never returned by the API (select: false + not serialized).
        employeeId: { type: String, required: true, select: false, immutable: true },
        category: {
            type: String,
            enum: ["suggestion", "feedback"],
            default: "suggestion",
        },
        message: {
            type: String,
            required: true,
            trim: true,
            minlength: 4,
            maxlength: 1000,
        },
        reactions: { type: [reactionSchema], default: [], select: false },

        // Loaded only by the comment endpoints, so the post list stays light
        comments: { type: [commentSchema], default: [], select: false },
        // Visible (not removed) comments. Kept in step with $inc, so lists don't need the array
        commentCount: { type: Number, default: 0, min: 0 },

        isEdited: { type: Boolean, default: false },

        // Old versions, so editing can't erase an inappropriate message
        editHistory: {
            type: [{ _id: false, message: String, category: String, editedAt: Date }],
            default: [],
            select: false,
        },

        // Soft delete, so abusive posts stay in the DB for later checking
        isRemoved: { type: Boolean, default: false },
        removedAt: { type: Date, default: null },
        // employeeId of whoever removed it (the author or an admin). Never sent to the client.
        removedBy: { type: String, default: null },
    },
    { timestamps: true }
);

feedbackSchema.index({ isRemoved: 1, createdAt: -1 });

export default mongoose.model("Feedback", feedbackSchema);