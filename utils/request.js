import mongoose from "mongoose";
import { uploadToS3 } from "./s3Upload/s3.js";
import { AppError } from "./AppError.js";

/**
 * Check whether a value is a valid 24-hex MongoDB ObjectId.
 */
export const isValidObjectId = (id) => mongoose.Types.ObjectId.isValid(id);

/**
 * Safely parse a JSON string; returns `fallback` on failure instead of throwing.
 *
 * @param {unknown} value
 * @param {unknown} [fallback=null]
 */
export const safeJsonParse = (value, fallback = null) => {
    if (typeof value !== "string") return value ?? fallback;
    try {
        return JSON.parse(value);
    } catch {
        return fallback;
    }
};

/**
 * Parse a JSON string or pass through an already-parsed value.
 * Throws `AppError(errorMessage, 400)` if JSON parsing fails.
 *
 * @param {unknown} value
 * @param {string} errorMessage
 */
export const parseJsonOrThrow = (value, errorMessage = "Invalid JSON format") => {
    if (typeof value !== "string") return value;
    try {
        return JSON.parse(value);
    } catch {
        throw new AppError(errorMessage, 400);
    }
};

/**
 * Build a case-insensitive MongoDB RegExp with escaped special characters.
 * Prevents regex syntax crashes and ReDoS on user search strings.
 *
 * @param {string} value
 * @returns {RegExp}
 */
export const buildSearchRegex = (value) =>
    new RegExp(String(value).replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i");

/**
 * Normalize a multer request into a flat array of uploaded files.
 */
export const getUploadedFiles = (req) => {
    if (Array.isArray(req.files)) return req.files;
    if (req.files && typeof req.files === "object") return Object.values(req.files).flat();
    return req.file ? [req.file] : [];
};

/**
 * Upload a single multer file object to S3 and return its Location URL (or null).
 *
 * @param {Express.Multer.File | undefined | null} file
 * @returns {Promise<string | null>}
 */
export const uploadSingleFileToS3 = async (file, options = {}) => {
    if (!file) return null;
    const result = await uploadToS3(file.buffer, file.originalname, file.mimetype, options);
    return result?.Location || null;
};

/**
 * Extract the authenticated user's ID string/ObjectId regardless of middleware shape.
 */
export const getAuthUserId = (req) => {
    const user = req.user || req.auth;
    return user?._id || user?.id || user?.userId || null;
};
