import { AppError } from "./AppError.js";
import { fail } from "./apiResponse.js";

/**
 * Wraps an async Express controller and maps thrown errors into standard
 * JSON responses (AppError, Mongo duplicate key 11000, Mongoose validation/cast).
 *
 * @param {(req: import("express").Request, res: import("express").Response, next: import("express").NextFunction) => Promise<unknown>} fn
 * @returns {import("express").RequestHandler}
 */
export const asyncHandler = (fn) => async (req, res, next) => {
    try {
        await fn(req, res, next);
    } catch (err) {
        if (err instanceof AppError || err?.isOperational) {
            const extra = Array.isArray(err.details)
                ? { errors: err.details }
                : err.details && typeof err.details === "object"
                    ? err.details
                    : {};
            return fail(res, err.message, err.statusCode || 400, extra);
        }

        if (err?.code === 11000) {
            const keys = err.keyPattern ? Object.keys(err.keyPattern).join(", ") : "";
            const message = keys ? `Duplicate entry for ${keys}` : "Duplicate entry";
            return fail(res, message, 409);
        }

        if (err?.name === "CastError") {
            return fail(res, `Invalid ${err.path || "identifier"}`, 400);
        }

        if (err?.name === "ValidationError") {
            const errors = Object.values(err.errors || {}).map((e) => ({
                field: e.path || "field",
                message: e.message,
            }));
            return fail(res, "Validation failed", 400, { errors });
        }

        console.error(err);
        const message =
            process.env.NODE_ENV === "production"
                ? "Internal server error"
                : err?.message || "Server error";
        return fail(res, message, 500);
    }
};

export default asyncHandler;
