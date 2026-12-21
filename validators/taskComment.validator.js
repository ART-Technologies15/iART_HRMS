import { z } from "zod";
import { PROJECT_LIMITS } from "../config/projectPolicy.js";
import {
    objectIdSchema,
    paginationQuerySchema,
    trimmedString,
} from "./common.validator.js";

export const addTaskCommentSchema = {
    params: z.object({
        taskId: objectIdSchema,
    }),
    body: z.object({
        message: trimmedString(PROJECT_LIMITS.MAX_COMMENT_LENGTH),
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
