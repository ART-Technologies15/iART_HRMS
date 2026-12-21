import mongoose from "mongoose";

/**
 * Join collection: Task <-> User.
 * Pure assignment record tracking who assigned whom and when.
 * Full assignment/unassignment history is recorded in Activity.
 */
const taskAssignmentSchema = new mongoose.Schema(
    {
        task: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "Task",
            required: true,
        },

        // Denormalized for fast "tasks of user X in project Y" queries
        project: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "Project",
            required: true,
        },

        user: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User",
            required: true,
        },

        assignedBy: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User",
            required: true,
        },

        assignedAt: {
            type: Date,
            default: Date.now,
        },

        isActive: {
            type: Boolean,
            default: true,
        },

        unassignedBy: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User",
            default: null,
        },

        unassignedAt: {
            type: Date,
            default: null,
        },
    },
    { timestamps: true }
);

taskAssignmentSchema.index({ task: 1, user: 1 }, { unique: true });
taskAssignmentSchema.index({ user: 1, isActive: 1, project: 1 });
taskAssignmentSchema.index({ task: 1, isActive: 1 });

export default mongoose.model("TaskAssignment", taskAssignmentSchema);
