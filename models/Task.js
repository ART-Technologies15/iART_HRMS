import mongoose from "mongoose";
import {
    FALLBACK_STATUS_KEY,
    PRIORITIES,
    STATUS_KINDS,
} from "../constants/projectConstants.js";

const taskSchema = new mongoose.Schema(
    {
        project: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "Project",
            required: true,
            index: true,
        },

        title: { type: String, required: true, trim: true },
        description: { type: String, trim: true, default: "" },

        // References ProjectStatus.key within the same project (no enum; custom statuses allowed)
        status: {
            type: String,
            required: true,
            trim: true,
            lowercase: true,
            default: FALLBACK_STATUS_KEY,
            index: true,
        },

        // Denormalized immutable kind from ProjectStatus for fast filtering/stats
        statusKind: {
            type: String,
            enum: STATUS_KINDS,
            required: true,
            default: "backlog",
            index: true,
        },

        priority: {
            type: String,
            enum: PRIORITIES,
            default: "medium",
        },

        startDate: { type: Date, default: null },
        dueDate: { type: Date, default: null, index: true },
        completedAt: { type: Date, default: null },

        estimatedHours: { type: Number, default: 0 },

        // Optional grouping inside a project, e.g. "Phase 1", "Design", "Sprint 3"
        section: { type: String, trim: true, default: null, index: true },

        // Optional hierarchy (one level of subtasks)
        parentTask: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "Task",
            default: null,
            index: true,
        },

        tags: [{ type: String, trim: true, lowercase: true }],

        attachments: [
            {
                name: String,
                url: String, // S3 URL
                uploadedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
                uploadedAt: { type: Date, default: Date.now },
                _id: false,
            },
        ],

        statusHistory: [
            {
                from: String,
                to: String,
                changedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
                changedAt: { type: Date, default: Date.now },
                remark: String,
                _id: false,
            },
        ],

        createdBy: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User",
            required: true,
        },
        updatedBy: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User",
            default: null,
        },

        isArchived: { type: Boolean, default: false, index: true },
    },
    { timestamps: true }
);

taskSchema.index({ project: 1, status: 1, isArchived: 1 });
taskSchema.index({ project: 1, statusKind: 1, dueDate: 1 });
taskSchema.index({ project: 1, parentTask: 1, isArchived: 1 });
taskSchema.index({ project: 1, createdAt: -1 });

export default mongoose.model("Task", taskSchema);
