import { AppError } from "../utils/AppError.js";
import { fail } from "../utils/apiResponse.js";

/**
 * Global Express error-handling middleware (register after all routes).
 * Maps operational AppError instances, Mongoose errors, Multer errors,
 * and unexpected failures into safe JSON responses.
 */
export const errorHandler = (err, req, res, _next) => {
    if (res.headersSent) {
        return;
    }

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

    if (err?.name === "MulterError") {
        return fail(res, err.message || "File upload error", 400);
    }

    console.error("[UNHANDLED_ERROR]", {
        method: req.method,
        path: req.originalUrl,
        message: err?.message,
        stack: err?.stack,
    });

    const message =
        process.env.NODE_ENV === "production"
            ? "Internal server error"
            : err?.message || "Server error";

    return fail(res, message, 500);
};

export default errorHandler;
