import { ADMIN_HR_ROLES, ADMIN_ONLY, hasRole } from "../../constants/roles.js";
import { authenticateRequest } from "../authMiddleware.js";

/**
 * HRMS-specific RBAC guard middleware.
 * Uses the common token verifier in middleware/authMiddleware.js.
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
