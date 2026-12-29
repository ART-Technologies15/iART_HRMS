import { fail } from "../utils/apiResponse.js";

/**
 * Format Zod v4 issues into [{ field, message }].
 *
 * @param {import("zod").ZodError} zodError
 * @param {string} source
 * @returns {Array<{ field: string, message: string }>}
 */
const formatZodIssues = (zodError, source) =>
    (zodError.issues || []).map((issue) => ({
        field: issue.path?.length ? issue.path.join(".") : source,
        message: issue.message,
    }));

/**
 * Express middleware that validates req.params, req.query, and req.body
 * against Zod schemas and writes parsed values onto req.validated (and
 * updates req.body / req.params / req.query safely for Express 5).
 *
 * Optional `options`:
 *  - `errorMode: "envelope"` (default): `{ success: false, message: "Validation failed", errors: [...] }`
 *  - `errorMode: "firstMessage"`: `{ success: false, message: firstIssue.message }` (preserves legacy API responses)
 *  - `statusCode`: override HTTP status on validation failure (default 400)
 *
 * @param {{ params?: import("zod").ZodTypeAny, query?: import("zod").ZodTypeAny, body?: import("zod").ZodTypeAny }} schemas
 * @param {{ errorMode?: "envelope" | "firstMessage", statusCode?: number, extra?: Record<string, unknown> }} [options]
 * @returns {import("express").RequestHandler}
 */
export const validate = (schemas = {}, options = {}) => (req, res, next) => {
    const { errorMode = "envelope", statusCode = 400, extra = {} } = options;
    const errors = [];
    const validated = {
        params: req.params,
        query: req.query,
        body: req.body,
    };

    if (schemas.params) {
        const result = schemas.params.safeParse(req.params ?? {});
        if (!result.success) {
            errors.push(...formatZodIssues(result.error, "params"));
        } else {
            validated.params = result.data;
        }
    }

    if (schemas.query) {
        const result = schemas.query.safeParse(req.query ?? {});
        if (!result.success) {
            errors.push(...formatZodIssues(result.error, "query"));
        } else {
            validated.query = result.data;
        }
    }

    if (schemas.body) {
        const result = schemas.body.safeParse(req.body ?? {});
        if (!result.success) {
            errors.push(...formatZodIssues(result.error, "body"));
        } else {
            validated.body = result.data;
        }
    }

    if (errors.length > 0) {
        if (errorMode === "firstMessage") {
            return fail(res, errors[0].message, statusCode, extra);
        }
        return fail(res, "Validation failed", statusCode, { errors, ...extra });
    }

    req.validated = validated;

    if (schemas.params && validated.params && typeof validated.params === "object") {
        Object.assign(req.params, validated.params);
    }
    if (schemas.body) {
        req.body = validated.body;
    }
    if (schemas.query) {
        // Express 5 defines req.query as a getter on IncomingMessage; override on instance cleanly.
        Object.defineProperty(req, "query", {
            value: validated.query,
            writable: true,
            configurable: true,
            enumerable: true,
        });
    }

    return next();
};

export default validate;
