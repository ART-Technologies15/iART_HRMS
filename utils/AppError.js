/**
 * Generic operational application error carrying an HTTP status code
 * and optional structured details (e.g. validation field errors).
 */
export class AppError extends Error {
    /**
     * @param {string} message Human-readable error message
     * @param {number} [statusCode=400] HTTP status code
     * @param {unknown} [details=null] Optional structured payload (e.g. errors array)
     */
    constructor(message, statusCode = 400, details = null) {
        super(message);
        this.name = "AppError";
        this.statusCode = statusCode;
        this.details = details;
        this.isOperational = true;
        Error.captureStackTrace?.(this, this.constructor);
    }
}

export default AppError;
