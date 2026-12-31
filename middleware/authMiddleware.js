import User from "../models/Users.js";
import ClientAddressBook from "../models/ClientAddressBook.js";
import { ACTOR_TYPES, TOKEN_AUDIENCE, verifyAccessToken } from "../services/auth.service.js";

/**
 * Common token-verification middleware shared by HRMS and Project Management.
 * Enforces audience separation (staff vs client) and active-account checks.
 * HRMS-specific RBAC guards live in middleware/hrms/rbacMiddleware.js.
 */

export const extractBearerToken = (req) => {
    const authHeader = req.headers.authorization;
    if (authHeader && authHeader.startsWith("Bearer")) {
        return authHeader.split(" ")[1] || null;
    }
    return null;
};

const loadStaffPrincipal = async (decoded, res) => {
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
    return user;
};

const loadClientPrincipal = async (decoded, res) => {
    const client = await ClientAddressBook.findById(decoded.id).select("-passwordHash");
    if (!client) {
        res.status(401).json({
            success: false,
            message: "Client not found or token invalid",
        });
        return null;
    }
    if (client.isDeleted === true || client.isActive === false) {
        res.status(403).json({
            success: false,
            message: "Your account is inactive. Please contact the administrator.",
        });
        return null;
    }
    return client;
};

/**
 * Shared staff authentication helper.
 * Rejects client tokens unconditionally.
 */
export const authenticateRequest = async (req, res) => {
    const token = extractBearerToken(req);
    if (!token) {
        res.status(401).json({
            success: false,
            message: "Not authorized, no token provided",
        });
        return null;
    }

    const { decoded, audience } = verifyAccessToken(token);
    if (audience !== TOKEN_AUDIENCE.STAFF) {
        res.status(403).json({
            success: false,
            message: "Client tokens cannot access this resource.",
        });
        return null;
    }

    const user = await loadStaffPrincipal(decoded, res);
    if (!user) return null;

    req.user = user;
    req.actor = user;
    req.actorType = ACTOR_TYPES.STAFF;
    return user;
};

/**
 * Require a valid staff JWT belonging to an active employee.
 * Used on every HRMS route and staff-only PM routes.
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
 * Require a valid client JWT belonging to an active ClientAddressBook record.
 */
export const protectClient = async (req, res, next) => {
    try {
        const token = extractBearerToken(req);
        if (!token) {
            return res.status(401).json({
                success: false,
                message: "Not authorized, no token provided",
            });
        }

        const { decoded, audience } = verifyAccessToken(token);
        if (audience !== TOKEN_AUDIENCE.CLIENT) {
            return res.status(403).json({
                success: false,
                message: "Client access token required.",
            });
        }

        const client = await loadClientPrincipal(decoded, res);
        if (!client) return;

        req.client = client;
        req.actor = client;
        req.actorType = ACTOR_TYPES.CLIENT;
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
 * Accept either an active staff token OR an active client token.
 * Attaches `req.actor`, `req.actorType` ("staff" | "client"), and `req.user` / `req.client`.
 * NOTE: Never use on HRMS routes — HRMS routes must always use `protect`.
 */
export const protectAny = async (req, res, next) => {
    try {
        const token = extractBearerToken(req);
        if (!token) {
            return res.status(401).json({
                success: false,
                message: "Not authorized, no token provided",
            });
        }

        const { decoded, audience } = verifyAccessToken(token);
        if (audience === TOKEN_AUDIENCE.CLIENT) {
            const client = await loadClientPrincipal(decoded, res);
            if (!client) return;
            req.client = client;
            req.actor = client;
            req.actorType = ACTOR_TYPES.CLIENT;
            return next();
        }

        const user = await loadStaffPrincipal(decoded, res);
        if (!user) return;
        req.user = user;
        req.actor = user;
        req.actorType = ACTOR_TYPES.STAFF;
        return next();
    } catch (err) {
        return res.status(401).json({
            success: false,
            message: "Not authorized, token failed",
            error: err.message,
        });
    }
};
