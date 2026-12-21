import { z } from "zod";
import { PROJECT_LIMITS } from "../config/projectPolicy.js";
import { HEX_COLOR_REGEX, STATUS_KEY_REGEX } from "../constants/projectConstants.js";

const OBJECT_ID_REGEX = /^[a-fA-F0-9]{24}$/;

/**
 * Deduplicate an array of IDs (ObjectId or string) while preserving order.
 *
 * @param {Array<string | import("mongoose").Types.ObjectId>} [ids=[]]
 * @returns {string[]}
 */
export const uniqueIds = (ids = []) => {
    const seen = new Set();
    const out = [];
    for (const id of ids) {
        const s = String(id).trim();
        if (s && !seen.has(s)) {
            seen.add(s);
            out.push(s);
        }
    }
    return out;
};

export const objectIdSchema = z
    .string({ error: "Identifier must be a string" })
    .trim()
    .regex(OBJECT_ID_REGEX, "Invalid ObjectId format");

export const optionalObjectIdSchema = z.preprocess(
    (val) => (val === "" || val === undefined ? undefined : val),
    objectIdSchema.nullable().optional()
);

/**
 * Trimmed non-empty string schema with configurable length bounds.
 *
 * @param {number} max
 * @param {number} [min=1]
 */
export const trimmedString = (max, min = 1) =>
    z
        .string()
        .trim()
        .min(min, min === 1 ? "Field is required" : `Must be at least ${min} characters`)
        .max(max, `Must be ${max} characters or less`);

/**
 * Optional trimmed string that preserves empty strings when provided or defaults cleanly.
 *
 * @param {number} max
 */
export const optionalTrimmedString = (max) =>
    z.string().trim().max(max, `Must be ${max} characters or less`).optional();

export const nullableDateSchema = z.preprocess((val) => {
    if (val === undefined) return undefined;
    if (val === null || val === "") return null;
    if (val instanceof Date) return val;
    const d = new Date(String(val));
    return Number.isNaN(d.getTime()) ? val : d;
}, z.date({ error: "Invalid date" }).nullable().optional());

export const queryDateSchema = z.preprocess((val) => {
    if (val === undefined || val === null || val === "") return undefined;
    const d = new Date(String(val));
    return Number.isNaN(d.getTime()) ? val : d;
}, z.date({ error: "Invalid date" }).optional());

export const booleanishSchema = z.preprocess((val) => {
    if (val === undefined || val === "") return undefined;
    if (typeof val === "boolean") return val;
    if (typeof val === "string") {
        const lower = val.trim().toLowerCase();
        if (lower === "true" || lower === "1") return true;
        if (lower === "false" || lower === "0") return false;
    }
    return val;
}, z.boolean({ error: "Must be a boolean" }).optional());

export const paginationQuerySchema = z.object({
    page: z.preprocess(
        (v) => (v === undefined || v === "" ? 1 : Number(v)),
        z.number().int().min(1).default(1)
    ),
    limit: z.preprocess(
        (v) => {
            if (v === undefined || v === "") return PROJECT_LIMITS.DEFAULT_PAGE_LIMIT;
            const n = Number(v);
            if (!Number.isFinite(n)) return v;
            return Math.min(Math.max(Math.trunc(n), 1), PROJECT_LIMITS.MAX_PAGE_LIMIT);
        },
        z.number().int().min(1).max(PROJECT_LIMITS.MAX_PAGE_LIMIT).default(PROJECT_LIMITS.DEFAULT_PAGE_LIMIT)
    ),
});

export const uniqueObjectIdsSchema = z
    .array(objectIdSchema)
    .transform((arr) => uniqueIds(arr));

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
