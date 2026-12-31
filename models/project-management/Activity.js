import mongoose from "mongoose";
import {
    ACTIVITY_ENTITY_TYPES,
    ACTOR_TYPES,
} from "../../constants/project-management/projectConstants.js";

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

        actorType: {
            type: String,
            enum: Object.values(ACTOR_TYPES),
            default: ACTOR_TYPES.STAFF,
        },

        actor: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User",
            default: null,
            required: function () {
                return this.actorType !== ACTOR_TYPES.CLIENT;
            },
        },

        actorClient: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "ClientAddressBook",
            default: null,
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
