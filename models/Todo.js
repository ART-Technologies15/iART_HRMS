
import mongoose from "mongoose";

const todoSchema = new mongoose.Schema(
    {
        title: {
            type: String,
            required: true,
            trim: true,
            maxlength: 200,
        },

        description: {
            type: String,
            trim: true,
            maxlength: 2000,
            default: "",
        },

        // Employee who created the task
        createdBy: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User",
            required: true,
            index: true,
        },

        // Employee responsible for completing the task
        assignedTo: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User",
            required: true,
            index: true,
        },

        priority: {
            type: String,
            enum: ["low", "medium", "high", "urgent"],
            default: "medium",
            index: true,
        },

        status: {
            type: String,
            enum: ["pending", "in_progress", "completed", "cancelled"],
            default: "pending",
            index: true,
        },

        dueDate: {
            type: Date,
            default: null,
            index: true,
        },

        completedAt: {
            type: Date,
            default: null,
        },

        // Optional checklist inside a task
        checklist: [
            {
                title: {
                    type: String,
                    required: true,
                    trim: true,
                },

                isCompleted: {
                    type: Boolean,
                    default: false,
                },

                completedAt: {
                    type: Date,
                    default: null,
                },
            },
        ],

        // Optional task completion notes
        completionNote: {
            type: String,
            trim: true,
            default: "",
            maxlength: 1000,
        },

        // Track the last user who updated the task
        updatedBy: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User",
            default: null,
        },
    },
    {
        timestamps: true,
    }
);

// Employee task listing
todoSchema.index({
    assignedTo: 1,
    status: 1,
    dueDate: 1,
});

// Creator task listing
todoSchema.index({
    createdBy: 1,
    createdAt: -1,
});

todoSchema.index({
    assignedTo: 1,
    createdAt: -1,
});

const Todo = mongoose.model("Todo", todoSchema);

export default Todo;
