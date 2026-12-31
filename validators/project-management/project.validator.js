import { z } from "zod";
import {
    PRIORITIES,
    PROJECT_ASSIGNMENT_TYPES,
    PROJECT_MEMBER_ROLES,
    PROJECT_STATUS,
} from "../../constants/project-management/projectConstants.js";
import { PROJECT_LIMITS } from "../../config/project-management/projectPolicy.js";
import {
    nullableDateSchema,
    objectIdSchema,
    optionalObjectIdSchema,
    optionalTrimmedString,
    paginationQuerySchema,
    tagsSchema,
    trimmedString,
    uniqueObjectIdsSchema,
} from "./pmCommon.validator.js";

const validateDateOrder = (startKey, endKey, label) => (data, ctx) => {
    if (data[startKey] && data[endKey] && data[endKey] < data[startKey]) {
        ctx.addIssue({
            code: "custom",
            path: [endKey],
            message: `${label} cannot be earlier than startDate`,
        });
    }
};

export const projectIdParamSchema = {
    params: z.object({
        projectId: objectIdSchema,
    }),
};

export const createProjectSchema = {
    body: z
        .object({
            name: trimmedString(150),
            code: trimmedString(40).transform((v) => v.toUpperCase()),
            description: optionalTrimmedString(PROJECT_LIMITS.MAX_TASK_DESCRIPTION_LENGTH).default(""),
            status: z.enum(PROJECT_STATUS).default("planning"),
            priority: z.enum(PRIORITIES).default("medium"),
            startDate: nullableDateSchema,
            endDate: nullableDateSchema,
            department: optionalTrimmedString(100).nullable().optional(),
            client: optionalObjectIdSchema,
            manager: optionalObjectIdSchema,
            managerId: optionalObjectIdSchema,
            assignmentType: z.enum(PROJECT_ASSIGNMENT_TYPES).default("specific"),
            memberIds: uniqueObjectIdsSchema.default([]),
            tags: tagsSchema.optional(),
        })
        .superRefine(validateDateOrder("startDate", "endDate", "endDate")),
};

export const getProjectsSchema = {
    query: paginationQuerySchema.extend({
        status: z.enum(PROJECT_STATUS).optional(),
        priority: z.enum(PRIORITIES).optional(),
        department: optionalTrimmedString(100),
        client: optionalObjectIdSchema,
        search: optionalTrimmedString(100),
    }),
};

export const updateProjectSchema = {
    params: z.object({
        projectId: objectIdSchema,
    }),
    body: z
        .object({
            name: trimmedString(150).optional(),
            description: optionalTrimmedString(PROJECT_LIMITS.MAX_TASK_DESCRIPTION_LENGTH),
            status: z.enum(PROJECT_STATUS).optional(),
            priority: z.enum(PRIORITIES).optional(),
            startDate: nullableDateSchema,
            endDate: nullableDateSchema,
            department: optionalTrimmedString(100).nullable().optional(),
            client: optionalObjectIdSchema,
            manager: optionalObjectIdSchema,
            managerId: optionalObjectIdSchema,
            assignmentType: z.enum(PROJECT_ASSIGNMENT_TYPES).optional(),
            memberIds: uniqueObjectIdsSchema.optional(),
            tags: tagsSchema.optional(),
        })
        .superRefine(validateDateOrder("startDate", "endDate", "endDate")),
};

export const updateProjectStatusSchema = {
    params: z.object({
        projectId: objectIdSchema,
    }),
    body: z.object({
        status: z.enum(PROJECT_STATUS),
        remark: optionalTrimmedString(PROJECT_LIMITS.MAX_REMARK_LENGTH),
    }),
};

export const addProjectMembersSchema = {
    params: z.object({
        projectId: objectIdSchema,
    }),
    body: z.object({
        userIds: uniqueObjectIdsSchema.refine((arr) => arr.length > 0, {
            message: "At least one valid userId is required",
        }),
        role: z.enum(PROJECT_MEMBER_ROLES).default("member"),
    }),
};

export const removeProjectMemberSchema = {
    params: z.object({
        projectId: objectIdSchema,
        userId: objectIdSchema,
    }),
};
