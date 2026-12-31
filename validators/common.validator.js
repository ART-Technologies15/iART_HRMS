import { z } from "zod";

const OBJECT_ID_REGEX = /^[a-fA-F0-9]{24}$/;

/**
 * Common Zod validation helpers shared by HRMS and Project Management.
 * Must NEVER import from hrms/ or project-management/ subfolders.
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

export const trimmedString = (max, min = 1) =>
    z
        .string()
        .trim()
        .min(min, min === 1 ? "Field is required" : `Must be at least ${min} characters`)
        .max(max, `Must be ${max} characters or less`);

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

export const createPaginationQuerySchema = ({ defaultLimit = 20, maxLimit = 100 } = {}) =>
    z.object({
        page: z.preprocess(
            (v) => (v === undefined || v === "" ? 1 : Number(v)),
            z.number().int().min(1).default(1)
        ),
        limit: z.preprocess(
            (v) => {
                if (v === undefined || v === "") return defaultLimit;
                const n = Number(v);
                if (!Number.isFinite(n)) return v;
                return Math.min(Math.max(Math.trunc(n), 1), maxLimit);
            },
            z.number().int().min(1).max(maxLimit).default(defaultLimit)
        ),
    });

export const paginationQuerySchema = createPaginationQuerySchema();

export const uniqueObjectIdsSchema = z
    .array(objectIdSchema)
    .transform((arr) => uniqueIds(arr));
