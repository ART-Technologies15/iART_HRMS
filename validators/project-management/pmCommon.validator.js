import { z } from "zod";
import { PROJECT_LIMITS } from "../../config/project-management/projectPolicy.js";
import {
    HEX_COLOR_REGEX,
    STATUS_KEY_REGEX,
    VISIBILITY_VALUES,
} from "../../constants/project-management/projectConstants.js";
import {
    booleanishSchema,
    createPaginationQuerySchema,
    nullableDateSchema,
    objectIdSchema,
    optionalObjectIdSchema,
    optionalTrimmedString,
    queryDateSchema,
    trimmedString,
    uniqueIds,
    uniqueObjectIdsSchema,
} from "../common.validator.js";

/**
 * Project-Management validator helpers (extends common.validator.js).
 */
export {
    booleanishSchema,
    nullableDateSchema,
    objectIdSchema,
    optionalObjectIdSchema,
    optionalTrimmedString,
    queryDateSchema,
    trimmedString,
    uniqueIds,
    uniqueObjectIdsSchema,
};

export const paginationQuerySchema = createPaginationQuerySchema({
    defaultLimit: PROJECT_LIMITS.DEFAULT_PAGE_LIMIT,
    maxLimit: PROJECT_LIMITS.MAX_PAGE_LIMIT,
});

export const statusKeySchema = z
    .string()
    .trim()
    .toLowerCase()
    .regex(STATUS_KEY_REGEX, "Invalid status key format");

export const hexColorSchema = z
    .string()
    .trim()
    .regex(HEX_COLOR_REGEX, "Color must be a valid hex code (e.g. #64748b)");

export const tagsSchema = z
    .array(
        z
            .string()
            .trim()
            .toLowerCase()
            .min(1, "Tag cannot be empty")
            .max(PROJECT_LIMITS.MAX_TAG_LENGTH)
    )
    .max(PROJECT_LIMITS.MAX_TAGS_COUNT)
    .transform((arr) => [...new Set(arr)]);

export const visibilitySchema = z.enum(VISIBILITY_VALUES);
