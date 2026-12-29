import jwt from "jsonwebtoken";
import User from "../models/Users.js";
import { ADMIN_HR_ROLES, ADMIN_ONLY, hasRole } from "../constants/roles.js";

/**
 * Extract Bearer token from Authorization header.
 *
 * @param {import("express").Request} req
 * @returns {string | null}
 */
export const extractBearerToken = (req) => {
    const authHeader = req.headers.authorization;
    if (authHeader && authHeader.startsWith("Bearer")) {
        return authHeader.split(" ")[1] || null;
    }
    return null;
};

/**
 * Shared authentication logic used by all auth middlewares.
 * Attaches `req.user` (without `passwordHash`) or writes the exact
 * 401/403 response and returns `null`.
 */
const authenticateRequest = async (req, res) => {
    const token = extractBearerToken(req);

    if (!token) {
        res.status(401).json({
            success: false,
            message: "Not authorized, no token provided",
        });
        return null;
    }

    const decoded = jwt.verify(token, process.env.SECRET_KEY);
    const user = await User.findById(decoded.id).select("-passwordHash");

    if (!user) {
        res.status(401).json({
            success: false,
            message: "User not found or token invalid",
        });
        return null;
    }

    if (!user.isActive) {
        res.status(403).json({
            success: false,
            message: "Your account is inactive. Please contact the administrator.",
        });
        return null;
    }

    req.user = user;
    return user;
};

/**
 * Require a valid JWT belonging to an active user.
 */
export const protect = async (req, res, next) => {
    try {
        const user = await authenticateRequest(req, res);
        if (!user) return;
        return next();
    } catch (err) {
        return res.status(401).json({
            success: false,
            message: "Not authorized, token failed",
            error: err.message,
        });
    }
};

/**
 * Reusable RBAC guard middleware. Assumes `protect` has already run
 * (if `req.user` is missing, responds with 401).
 *
 * @param {readonly string[]} allowedRoles
 * @param {{ message?: string, caseInsensitive?: boolean, extra?: Record<string, unknown> }} [options]
 * @returns {import("express").RequestHandler}
 */
export const authorizeRoles = (
    allowedRoles = [],
    {
        message = "Access denied. You do not have permission to access this resource.",
        caseInsensitive = false,
        extra = {},
    } = {}
) => (req, res, next) => {
    if (!req.user) {
        return res.status(401).json({
            success: false,
            message: "Authentication required",
        });
    }

    if (!hasRole(req.user, allowedRoles, { caseInsensitive })) {
        return res.status(403).json({
            success: false,
            message,
            ...extra,
        });
    }

    return next();
};

/**
 * Require an authenticated active Admin or HR user.
 */
export const protectAdminHr = async (req, res, next) => {
    try {
        const user = await authenticateRequest(req, res);
        if (!user) return;

        if (!hasRole(user, ADMIN_HR_ROLES)) {
            return res.status(403).json({
                success: false,
                message: "Access denied. Only Admin and HR can access this resource.",
            });
        }

        return next();
    } catch (err) {
        return res.status(401).json({
            success: false,
            message: "Not authorized, token failed",
            error: err.message,
        });
    }
};

/**
 * Require an authenticated active Admin user.
 */
export const protectAdmin = async (req, res, next) => {
    try {
        const user = await authenticateRequest(req, res);
        if (!user) return;

        if (!hasRole(user, ADMIN_ONLY)) {
            return res.status(403).json({
                success: false,
                message: "Access denied. Admins only.",
            });
        }

        return next();
    } catch (err) {
        return res.status(401).json({
            success: false,
            message: "Not authorized, token failed",
            error: err.message,
        });
    }
};
