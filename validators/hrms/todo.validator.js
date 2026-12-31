import { AppError } from "../../utils/AppError.js";

export const TODO_STATUSES = Object.freeze(["pending", "in_progress", "completed", "cancelled"]);
export const TODO_PRIORITIES = Object.freeze(["low", "medium", "high", "urgent"]);
export const TODO_SORT_FIELDS = Object.freeze([
    "dueDate",
    "createdAt",
    "updatedAt",
    "priority",
    "status",
    "title",
]);

export const todoError = (message, statusCode = 400, code = "BAD_REQUEST") =>
    new AppError(message, statusCode, { code });

export const validateTodoStatus = (status) => {
    if (!TODO_STATUSES.includes(status)) {
        throw todoError("Invalid task status", 400, "INVALID_STATUS");
    }
};

export const validateTodoPriority = (priority) => {
    if (!TODO_PRIORITIES.includes(priority)) {
        throw todoError("Invalid task priority", 400, "INVALID_PRIORITY");
    }
};

export const validateTodoDate = (date, field = "date") => {
    if (!date) return null;
    const parsedDate = new Date(date);
    if (Number.isNaN(parsedDate.getTime())) {
        throw todoError(`Invalid ${field}`, 400, "INVALID_DATE");
    }
    return parsedDate;
};

export const validateTodoTitle = (title, emptyMessage = "Task title is required") => {
    if (typeof title !== "string" || !title.trim()) {
        throw todoError(emptyMessage, 400, "TODO_TITLE_REQUIRED");
    }
    if (title.trim().length > 200) {
        throw todoError("Task title cannot exceed 200 characters", 400, "TODO_TITLE_TOO_LONG");
    }
    return title.trim();
};

export const validateTodoDescription = (description) => {
    if (typeof description !== "string" || description.length > 2000) {
        throw todoError("Description cannot exceed 2000 characters", 400, "INVALID_DESCRIPTION");
    }
    return description.trim();
};

export const validateCompletionNote = (note) => {
    if (typeof note !== "string" || note.length > 1000) {
        throw todoError(
            "Completion note cannot exceed 1000 characters",
            400,
            "INVALID_COMPLETION_NOTE"
        );
    }
    return note.trim();
};

export const validateChecklist = (checklist) => {
    if (!Array.isArray(checklist)) {
        throw todoError("Checklist must be an array", 400, "INVALID_CHECKLIST");
    }
};
