import jwt from "jsonwebtoken";
import bcrypt from "bcryptjs";
import * as userRepo from "../repositories/user.repository.js";
import * as clientRepo from "../repositories/clientAddressBook.repository.js";
import { AppError } from "../utils/AppError.js";

/**
 * Common authentication service shared by HRMS and Project Management.
 * Owns password hashing, token issuance/verification, and client password changes.
 * Never imports HRMS-only or PM-only modules.
 */

export const TOKEN_AUDIENCE = Object.freeze({
    STAFF: "staff",
    CLIENT: "client",
});

export const ACTOR_TYPES = Object.freeze({
    STAFF: "staff",
    CLIENT: "client",
});

const SALT_ROUNDS = 10;
const DEFAULT_TOKEN_EXPIRY = "7d";

export const hashPassword = async (plainPassword) => {
    if (typeof plainPassword !== "string" || plainPassword.length < 6) {
        throw new AppError("Password must be at least 6 characters long", 400);
    }
    return bcrypt.hash(plainPassword, SALT_ROUNDS);
};

export const comparePassword = async (plainPassword, passwordHash) => {
    if (!plainPassword || !passwordHash) return false;
    return bcrypt.compare(plainPassword, passwordHash);
};

export const issueStaffToken = (userId, { expiresIn = DEFAULT_TOKEN_EXPIRY } = {}) =>
    jwt.sign(
        { id: String(userId), actorType: ACTOR_TYPES.STAFF },
        process.env.SECRET_KEY,
        { expiresIn, audience: TOKEN_AUDIENCE.STAFF }
    );

export const issueClientToken = (clientId, { expiresIn = DEFAULT_TOKEN_EXPIRY } = {}) =>
    jwt.sign(
        { id: String(clientId), actorType: ACTOR_TYPES.CLIENT },
        process.env.SECRET_KEY,
        { expiresIn, audience: TOKEN_AUDIENCE.CLIENT }
    );

/**
 * Verify a JWT and return `{ decoded, audience }`.
 * - Staff and client tokens carry distinct `aud` claims.
 * - Optional transition switch `ALLOW_LEGACY_STAFF_TOKENS=true` accepts old
 *   staff tokens that had no `aud` claim, while still rejecting `aud="client"`.
 */
export const verifyAccessToken = (token) => {
    const decoded = jwt.verify(token, process.env.SECRET_KEY);
    if (!decoded || typeof decoded !== "object" || !decoded.id) {
        throw new AppError("Invalid token payload", 401);
    }

    if (decoded.aud === TOKEN_AUDIENCE.CLIENT) {
        return { decoded, audience: TOKEN_AUDIENCE.CLIENT };
    }
    if (decoded.aud === TOKEN_AUDIENCE.STAFF) {
        return { decoded, audience: TOKEN_AUDIENCE.STAFF };
    }

    if (!decoded.aud && process.env.ALLOW_LEGACY_STAFF_TOKENS === "true") {
        return { decoded, audience: TOKEN_AUDIENCE.STAFF };
    }

    throw new AppError("Invalid token audience", 401);
};

export const loginStaff = async ({ email, password }) => {
    if (!email || !password) {
        const missing = [];
        if (!email) missing.push("email");
        if (!password) missing.push("password");
        throw new AppError(`Missing required fields: ${missing.join(", ")}`, 400);
    }

    const user = await userRepo.findOne(
        { email, isActive: true },
        { select: "+passwordHash" }
    );
    if (!user || !(await user.matchPassword(password))) {
        throw new AppError("Invalid email or password", 401);
    }

    const token = issueStaffToken(user._id);
    const { passwordHash: _passwordHash, ...userData } = user.toObject();

    return {
        token,
        user: {
            ...userData,
            leaveInfo: user.leaveInfo,
        },
    };
};

export const loginClient = async ({ email, password }) => {
    const normalizedEmail = String(email || "").trim().toLowerCase();
    if (!normalizedEmail || !password) {
        const missing = [];
        if (!normalizedEmail) missing.push("email");
        if (!password) missing.push("password");
        throw new AppError(`Missing required fields: ${missing.join(", ")}`, 400);
    }

    const client = await clientRepo.findForAuthByEmail(normalizedEmail);
    if (!client || !client.passwordHash || !(await client.matchPassword(password))) {
        throw new AppError("Invalid email or password", 401);
    }
    if (client.isDeleted === true || client.isActive === false) {
        throw new AppError("Your account is inactive. Please contact the administrator.", 403);
    }

    const token = issueClientToken(client._id);
    const clientData = client.toObject();
    delete clientData.passwordHash;

    return {
        token,
        client: {
            ...clientData,
            actorType: ACTOR_TYPES.CLIENT,
        },
    };
};

/**
 * Staff/admin sets or resets a client's password.
 * Requires a non-empty unique email on the client record.
 */
export const setClientPassword = async (clientId, newPassword, { mustChangePassword = true } = {}) => {
    const client = await clientRepo.findByIdForAuth(clientId, { includePassword: false });
    if (!client) throw new AppError("Client not found", 404);

    if (!client.email || !String(client.email).trim()) {
        throw new AppError("Client must have an email address before setting a password", 400);
    }

    const duplicate = await clientRepo.existsWithLoginEmail(client.email, client._id);
    if (duplicate) {
        throw new AppError("Another client login already uses this email", 409);
    }

    const passwordHash = await hashPassword(newPassword);
    return clientRepo.findByIdAndUpdate(
        client._id,
        {
            $set: {
                passwordHash,
                mustChangePassword: Boolean(mustChangePassword),
                passwordChangedAt: new Date(),
            },
        },
        { new: true, runValidators: true }
    );
};

/**
 * Authenticated client changes their own password.
 */
export const changeOwnClientPassword = async (clientId, { currentPassword, newPassword }) => {
    if (!currentPassword || !newPassword) {
        throw new AppError("currentPassword and newPassword are required", 400);
    }
    if (currentPassword === newPassword) {
        throw new AppError("New password cannot be same as current password", 400);
    }

    const client = await clientRepo.findByIdForAuth(clientId, { includePassword: true });
    if (!client) throw new AppError("Client not found", 404);
    if (client.isDeleted === true || client.isActive === false) {
        throw new AppError("Your account is inactive. Please contact the administrator.", 403);
    }

    const matches = await comparePassword(currentPassword, client.passwordHash);
    if (!matches) {
        throw new AppError("Current password is incorrect", 400);
    }

    const passwordHash = await hashPassword(newPassword);
    return clientRepo.findByIdAndUpdate(
        client._id,
        {
            $set: {
                passwordHash,
                mustChangePassword: false,
                passwordChangedAt: new Date(),
            },
        },
        { new: true, runValidators: true }
    );
};
