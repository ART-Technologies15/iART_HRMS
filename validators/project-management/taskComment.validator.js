import { z } from "zod";
import { PROJECT_LIMITS } from "../../config/project-management/projectPolicy.js";
import {
    objectIdSchema,
    paginationQuerySchema,
    trimmedString,
    visibilitySchema,
} from "./pmCommon.validator.js";

export const addTaskCommentSchema = {
    params: z.object({
        taskId: objectIdSchema,
    }),
    body: z.object({
        message: trimmedString(PROJECT_LIMITS.MAX_COMMENT_LENGTH),
        visibility: visibilitySchema.optional(),
    }),
};

export const getTaskCommentsSchema = {
    params: z.object({
        taskId: objectIdSchema,
    }),
    query: paginationQuerySchema,
};

export const deleteTaskCommentSchema = {
    params: z.object({
        taskId: objectIdSchema,
        commentId: objectIdSchema,
    }),
};
