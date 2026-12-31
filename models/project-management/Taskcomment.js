import mongoose from "mongoose";
import {
    ACTOR_TYPES,
    VISIBILITY,
    VISIBILITY_VALUES,
} from "../../constants/project-management/projectConstants.js";

/**
 * Comments / discussion on a task.
 * Separate collection (not an array inside Task) so a busy task
 * never grows its document, and comments can be paginated.
 */
const taskCommentSchema = new mongoose.Schema(
    {
        task: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "Task",
            required: true,
        },

        // Denormalized for project-level activity queries
        project: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "Project",
            required: true,
        },

        authorType: {
            type: String,
            enum: Object.values(ACTOR_TYPES),
            default: ACTOR_TYPES.STAFF,
        },

        user: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User",
            default: null,
            required: function () {
                return this.authorType !== ACTOR_TYPES.CLIENT;
            },
        },

        client: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "ClientAddressBook",
            default: null,
        },

        visibility: {
            type: String,
            enum: VISIBILITY_VALUES,
            default: VISIBILITY.INTERNAL,
            index: true,
        },

        message: { type: String, required: true, trim: true, maxlength: 2000 },

        isDeleted: { type: Boolean, default: false },
    },
    { timestamps: true }
);

taskCommentSchema.index({ task: 1, isDeleted: 1, createdAt: -1 });
taskCommentSchema.index({ project: 1, createdAt: -1 });
taskCommentSchema.index({ task: 1, visibility: 1, isDeleted: 1, createdAt: -1 });

export default mongoose.model("TaskComment", taskCommentSchema);