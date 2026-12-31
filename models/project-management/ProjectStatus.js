import mongoose from "mongoose";
import {
    DEFAULT_STATUS_COLOR,
    HEX_COLOR_REGEX,
    STATUS_KEY_REGEX,
    STATUS_KINDS,
} from "../../constants/project-management/projectConstants.js";

/**
 * Per-project custom task status definition.
 * Rows are never deleted; removal sets isActive=false (tombstone) so a removed
 * status key cannot be re-created later in the same project.
 */
const projectStatusSchema = new mongoose.Schema(
    {
        project: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "Project",
            required: true,
        },

        // Immutable slug key stored on Task.status (e.g. "in_review")
        key: {
            type: String,
            required: true,
            trim: true,
            lowercase: true,
            match: STATUS_KEY_REGEX,
        },

        label: {
            type: String,
            required: true,
            trim: true,
            maxlength: 40,
        },

        // Immutable semantic kind driving statistics & completion logic
        kind: {
            type: String,
            enum: STATUS_KINDS,
            required: true,
            default: "open",
        },

        color: {
            type: String,
            default: DEFAULT_STATUS_COLOR,
            match: HEX_COLOR_REGEX,
        },

        order: {
            type: Number,
            default: 0,
        },

        isDefault: {
            type: Boolean,
            default: false,
        },

        // Protected statuses (e.g. "backlog") cannot be removed
        isProtected: {
            type: Boolean,
            default: false,
        },

        isActive: {
            type: Boolean,
            default: true,
        },

        createdBy: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User",
            default: null,
        },

        removedBy: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User",
            default: null,
        },

        removedAt: {
            type: Date,
            default: null,
        },
    },
    { timestamps: true }
);

projectStatusSchema.index({ project: 1, key: 1 }, { unique: true });
projectStatusSchema.index({ project: 1, isActive: 1, order: 1 });

export default mongoose.model("ProjectStatus", projectStatusSchema);
