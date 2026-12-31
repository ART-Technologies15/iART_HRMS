import { z } from "zod";
import { PROJECT_LIMITS } from "../../config/project-management/projectPolicy.js";
import {
    DEFAULT_STATUS_COLOR,
    STATUS_KINDS,
} from "../../constants/project-management/projectConstants.js";
import { toStatusKey } from "../../utils/slug.js";
import {
    booleanishSchema,
    hexColorSchema,
    objectIdSchema,
    statusKeySchema,
    trimmedString,
} from "./pmCommon.validator.js";

const statusLabelSchema = trimmedString(PROJECT_LIMITS.MAX_STATUS_LABEL_LENGTH).refine(
    (label) => toStatusKey(label).length > 0,
    { message: "Label must contain at least one letter or digit" }
);

export const getStatusesSchema = {
    params: z.object({
        projectId: objectIdSchema,
    }),
    query: z.object({
        includeRemoved: booleanishSchema.default(false),
    }),
};

export const createStatusSchema = {
    params: z.object({
        projectId: objectIdSchema,
    }),
    body: z.object({
        label: statusLabelSchema,
        kind: z.enum(STATUS_KINDS).default("open"),
        color: hexColorSchema.default(DEFAULT_STATUS_COLOR),
    }),
};

export const updateStatusSchema = {
    params: z.object({
        projectId: objectIdSchema,
        key: statusKeySchema,
    }),
    body: z
        .object({
            label: statusLabelSchema.optional(),
            color: hexColorSchema.optional(),
        })
        .refine((data) => data.label !== undefined || data.color !== undefined, {
            message: "Provide at least label or color to update",
        }),
};

export const reorderStatusesSchema = {
    params: z.object({
        projectId: objectIdSchema,
    }),
    body: z.object({
        keys: z
            .array(statusKeySchema)
            .min(1, "keys array is required")
            .refine((keys) => new Set(keys).size === keys.length, {
                message: "keys must not contain duplicates",
            }),
    }),
};

export const deleteStatusSchema = {
    params: z.object({
        projectId: objectIdSchema,
        key: statusKeySchema,
    }),
};
