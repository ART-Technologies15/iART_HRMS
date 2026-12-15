import mongoose from "mongoose";

const reactionSchema = new mongoose.Schema(
    {
        employeeId: { type: String, required: true },
        type: { type: String, enum: ["like", "dislike"], required: true },
    },
    { _id: false }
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

        isEdited: { type: Boolean, default: false },

        // Old versions, so editing can't erase an inappropriate message
        editHistory: {
            type: [{ _id: false, message: String, category: String, editedAt: Date }],
            default: [],
            select: false,
        },

        // Soft delete, so abusive posts stay in the DB for later checking
        isRemoved: { type: Boolean, default: false },
    },
    { timestamps: true }
);

feedbackSchema.index({ isRemoved: 1, createdAt: -1 });

export default mongoose.model("Feedback", feedbackSchema);