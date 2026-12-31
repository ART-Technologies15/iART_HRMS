import { z } from "zod";
import { PROJECT_LIMITS } from "../../config/project-management/projectPolicy.js";
import {
    FALLBACK_STATUS_KEY,
    MY_TASKS_SORT_OPTIONS,
    PRIORITIES,
    STATUS_KINDS,
} from "../../constants/project-management/projectConstants.js";
import {
    booleanishSchema,
    nullableDateSchema,
    objectIdSchema,
    optionalObjectIdSchema,
    optionalTrimmedString,
    paginationQuerySchema,
    queryDateSchema,
    statusKeySchema,
    tagsSchema,
    trimmedString,
    uniqueObjectIdsSchema,
    visibilitySchema,
} from "./pmCommon.validator.js";

const taskDateCheck = (data, ctx) => {
    if (data.startDate && data.dueDate && data.dueDate < data.startDate) {
        ctx.addIssue({
            code: "custom",
            path: ["dueDate"],
            message: "dueDate cannot be earlier than startDate",
        });
    }
};

const userFilterSchema = z.preprocess(
    (val) => (val === "" ? undefined : val),
    z
        .union([z.literal("me"), objectIdSchema], {
            error: "user must be 'me' or a valid ObjectId",
        })
        .optional()
);

const taskQueryFields = {
    user: userFilterSchema,
    status: statusKeySchema.optional(),
    statusKind: z.enum(STATUS_KINDS).optional(),
    priority: z.enum(PRIORITIES).optional(),
    search: optionalTrimmedString(100),
    dueFrom: queryDateSchema,
    dueTo: queryDateSchema,
    overdue: booleanishSchema,
    topLevel: booleanishSchema,
    parentTask: z.preprocess(
        (v) => (v === "" ? undefined : v),
        objectIdSchema.optional()
    ),
    section: optionalTrimmedString(PROJECT_LIMITS.MAX_SECTION_LENGTH),
    visibility: visibilitySchema.optional(),
    sort: z.enum(MY_TASKS_SORT_OPTIONS).default("due"),
};

const dueRangeCheck = (data, ctx) => {
    if (data.dueFrom && data.dueTo && data.dueTo < data.dueFrom) {
        ctx.addIssue({
            code: "custom",
            path: ["dueTo"],
            message: "dueTo cannot be earlier than dueFrom",
        });
    }
};

export const taskIdParamSchema = {
    params: z.object({
        taskId: objectIdSchema,
    }),
};

export const createTaskSchema = {
    params: z.object({
        projectId: objectIdSchema,
    }),
    body: z
        .object({
            title: trimmedString(PROJECT_LIMITS.MAX_TASK_TITLE_LENGTH),
            description: optionalTrimmedString(PROJECT_LIMITS.MAX_TASK_DESCRIPTION_LENGTH).default(""),
            priority: z.enum(PRIORITIES).default("medium"),
            startDate: nullableDateSchema,
            dueDate: nullableDateSchema,
            estimatedHours: z.coerce.number().min(0).max(10000).default(0),
            section: optionalTrimmedString(PROJECT_LIMITS.MAX_SECTION_LENGTH).nullable().optional(),
            tags: tagsSchema.default([]),
            parentTask: optionalObjectIdSchema,
            status: statusKeySchema.default(FALLBACK_STATUS_KEY),
            visibility: visibilitySchema.optional(),
            assigneeIds: uniqueObjectIdsSchema.default([]),
        })
        .superRefine(taskDateCheck),
};

export const getMyTasksSchema = {
    query: paginationQuerySchema
        .extend({
            project: z.preprocess(
                (v) => (v === "" ? undefined : v),
                objectIdSchema.optional()
            ),
            ...taskQueryFields,
        })
        .superRefine(dueRangeCheck),
};

export const getProjectTasksSchema = {
    params: z.object({
        projectId: objectIdSchema,
    }),
    query: paginationQuerySchema
        .extend(taskQueryFields)
        .superRefine(dueRangeCheck),
};

export const updateTaskSchema = {
    params: z.object({
        taskId: objectIdSchema,
    }),
    body: z
        .object({
            title: trimmedString(PROJECT_LIMITS.MAX_TASK_TITLE_LENGTH).optional(),
            description: optionalTrimmedString(PROJECT_LIMITS.MAX_TASK_DESCRIPTION_LENGTH),
            priority: z.enum(PRIORITIES).optional(),
            startDate: nullableDateSchema,
            dueDate: nullableDateSchema,
            estimatedHours: z.coerce.number().min(0).max(10000).optional(),
            section: optionalTrimmedString(PROJECT_LIMITS.MAX_SECTION_LENGTH).nullable().optional(),
            tags: tagsSchema.optional(),
            parentTask: optionalObjectIdSchema,
            visibility: visibilitySchema.optional(),
            assigneeIds: uniqueObjectIdsSchema.optional(),
        })
        .superRefine(taskDateCheck),
};

export const updateTaskStatusSchema = {
    params: z.object({
        taskId: objectIdSchema,
    }),
    body: z.object({
        status: statusKeySchema,
        remark: optionalTrimmedString(PROJECT_LIMITS.MAX_REMARK_LENGTH),
    }),
};

export const assignTaskUsersSchema = {
    params: z.object({
        taskId: objectIdSchema,
    }),
    body: z.object({
        userIds: uniqueObjectIdsSchema.refine((arr) => arr.length > 0, {
            message: "At least one valid userId is required",
        }),
    }),
};

export const unassignTaskUserSchema = {
    params: z.object({
        taskId: objectIdSchema,
        userId: objectIdSchema,
    }),
};

export const getTaskActivitySchema = {
    params: z.object({
        taskId: objectIdSchema,
    }),
    query: paginationQuerySchema,
};
