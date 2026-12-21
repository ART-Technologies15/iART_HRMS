import mongoose from "mongoose";
import { ACTIVITY_ENTITY_TYPES } from "../constants/projectConstants.js";

/**
 * Generic audit / activity log model.
 * Designed to be reusable across modules; written through activity.service.js.
 */
const activitySchema = new mongoose.Schema(
    {
        project: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "Project",
            default: null,
        },

        task: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "Task",
            default: null,
        },

        entityType: {
            type: String,
            enum: ACTIVITY_ENTITY_TYPES,
            required: true,
        },

        entityId: {
            type: mongoose.Schema.Types.ObjectId,
            required: true,
        },

        action: {
            type: String,
            required: true,
            trim: true,
        },

        actor: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User",
            required: true,
        },

        meta: {
            type: mongoose.Schema.Types.Mixed,
            default: {},
        },
    },
    {
        timestamps: { createdAt: true, updatedAt: false },
    }
);

activitySchema.index({ task: 1, createdAt: -1 });
activitySchema.index({ project: 1, createdAt: -1 });

export default mongoose.model("Activity", activitySchema);
