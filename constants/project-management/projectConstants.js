import { ADMIN_HR_ROLES } from "../roles.js";

/**
 * Domain constants for the Projects & Tasks module.
 * All enum values, default statuses, and activity action names live here.
 */

export const FULL_ACCESS_ROLES = ADMIN_HR_ROLES;

export const VISIBILITY = Object.freeze({
    INTERNAL: "internal",
    CLIENT: "client",
});

export const VISIBILITY_VALUES = Object.freeze(Object.values(VISIBILITY));

export const ACTOR_TYPES = Object.freeze({
    STAFF: "staff",
    CLIENT: "client",
});

export const PROJECT_STATUS = Object.freeze([
    "planning",
    "active",
    "on_hold",
    "completed",
    "cancelled",
]);

export const PROJECT_ASSIGNMENT_TYPES = Object.freeze(["all", "specific"]);

export const PROJECT_MEMBER_ROLES = Object.freeze([
    "lead",
    "member",
    "reviewer",
    "viewer",
]);

export const PROJECT_MEMBER_STATUS = Object.freeze(["active", "removed"]);

export const PRIORITIES = Object.freeze(["low", "medium", "high", "critical"]);

export const STATUS_KINDS = Object.freeze([
    "backlog",
    "open",
    "in_progress",
    "done",
    "cancelled",
]);

export const CLOSED_STATUS_KINDS = Object.freeze(["done", "cancelled"]);

export const DEFAULT_PROJECT_STATUSES = Object.freeze([
    Object.freeze({
        key: "backlog",
        label: "Backlog",
        kind: "backlog",
        color: "#64748b",
        order: 0,
        isDefault: true,
        isProtected: true,
    }),
    Object.freeze({
        key: "pending",
        label: "Pending",
        kind: "open",
        color: "#f59e0b",
        order: 1,
        isDefault: true,
        isProtected: false,
    }),
    Object.freeze({
        key: "progress",
        label: "In Progress",
        kind: "in_progress",
        color: "#3b82f6",
        order: 2,
        isDefault: true,
        isProtected: false,
    }),
    Object.freeze({
        key: "complete",
        label: "Complete",
        kind: "done",
        color: "#10b981",
        order: 3,
        isDefault: true,
        isProtected: false,
    }),
    Object.freeze({
        key: "cancelled",
        label: "Cancelled",
        kind: "cancelled",
        color: "#ef4444",
        order: 4,
        isDefault: true,
        isProtected: false,
    }),
]);

export const ACTIVITY_ENTITY_TYPES = Object.freeze(["task", "status", "project"]);

export const ACTIVITY_ACTIONS = Object.freeze({
    TASK_CREATED: "TASK_CREATED",
    TASK_UPDATED: "TASK_UPDATED",
    TASK_DELETED: "TASK_DELETED",
    TASK_ASSIGNED: "TASK_ASSIGNED",
    TASK_UNASSIGNED: "TASK_UNASSIGNED",
    TASK_STATUS_CHANGED: "TASK_STATUS_CHANGED",
    TASK_COMPLETED_TOGGLED: "TASK_COMPLETED_TOGGLED",
    STATUS_CREATED: "STATUS_CREATED",
    STATUS_UPDATED: "STATUS_UPDATED",
    STATUS_REORDERED: "STATUS_REORDERED",
    STATUS_REMOVED: "STATUS_REMOVED",
    TASKS_AUTO_MOVED: "TASKS_AUTO_MOVED",
});

export const MY_TASKS_SORT_OPTIONS = Object.freeze([
    "due",
    "priority",
    "created",
    "updated",
]);

export const STATUS_KEY_REGEX = /^[a-z0-9_]{1,40}$/;
export const HEX_COLOR_REGEX = /^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/;
export const DEFAULT_STATUS_COLOR = "#64748b";
export const FALLBACK_STATUS_KEY = "backlog";
export const REOPEN_FALLBACK_STATUS_KEY = "pending";
