import * as clientRepo from "../../repositories/clientAddressBook.repository.js";
import {
    hashPassword,
    setClientPassword as setClientPasswordAuth,
} from "../auth.service.js";
import { buildPaginationMeta } from "../../utils/pagination.js";
import { buildSearchRegex } from "../../utils/request.js";
import { AppError } from "../../utils/AppError.js";

// Explicitly forbids updating password / passwordHash or soft-delete fields
// through the general client update API.
const ALLOWED_UPDATE_FIELDS = ["name", "company", "address", "email", "phone"];

export const createClientAddress = async (
    userId,
    { name, company, address, email, phone, password }
) => {
    const normalizedEmail = String(email || "").trim().toLowerCase();
    const doc = {
        name,
        company,
        address,
        email: normalizedEmail,
        phone,
        createdBy: userId,
    };

    if (password) {
        if (!normalizedEmail) {
            throw new AppError("Email is required when setting a client password", 400);
        }
        const duplicate = await clientRepo.existsWithLoginEmail(normalizedEmail);
        if (duplicate) {
            throw new AppError("Another client login already uses this email", 409);
        }
        doc.passwordHash = await hashPassword(password);
        doc.mustChangePassword = true;
        doc.passwordChangedAt = new Date();
    }

    const created = await clientRepo.create(doc);
    return created.toObject();
};

export const getClientAddresses = async ({
    page = 1,
    limit = 10,
    search = "",
    isActive,
    isDeleted,
} = {}) => {
    const currentPage = Math.max(1, parseInt(page, 10) || 1);
    const perPage = Math.min(100, Math.max(1, parseInt(limit, 10) || 10));

    // Deleted clients are INCLUDED by default so the frontend can display them.
    // Callers may optionally filter with ?isDeleted=true or ?isDeleted=false.
    const filter = {};
    if (isActive === "true" || isActive === true) filter.isActive = true;
    else if (isActive === "false" || isActive === false) filter.isActive = false;

    if (isDeleted === "true" || isDeleted === true) filter.isDeleted = true;
    else if (isDeleted === "false" || isDeleted === false) filter.isDeleted = { $ne: true };

    if (String(search).trim()) {
        const regex = buildSearchRegex(String(search).trim());
        filter.$or = [
            { name: regex },
            { company: regex },
            { address: regex },
            { email: regex },
            { phone: regex },
        ];
    }

    const [clients, total] = await Promise.all([
        clientRepo.findPaginated(filter, {
            skip: (currentPage - 1) * perPage,
            limit: perPage,
        }),
        clientRepo.countDocuments(filter),
    ]);

    return {
        clients,
        pagination: buildPaginationMeta(total, currentPage, perPage, { includeFlags: true }),
    };
};

export const getClientAddressById = async (id) => {
    const client = await clientRepo.findById(id, {
        path: "createdBy",
        select: "name employeeId profilePhoto",
    });
    if (!client) throw new AppError("Client not found", 404);
    await client.populate("deletedBy", "name employeeId profilePhoto");
    return client;
};

export const updateClientAddress = async (id, body) => {
    if ("password" in body || "passwordHash" in body) {
        throw new AppError(
            "Password cannot be updated through this endpoint. Use PATCH /:id/password.",
            400
        );
    }

    const updateData = {};
    for (const field of ALLOWED_UPDATE_FIELDS) {
        if (body[field] !== undefined) {
            updateData[field] = body[field];
        }
    }

    if (!Object.keys(updateData).length) {
        throw new AppError("No valid fields provided for update", 400);
    }

    if (
        updateData.name !== undefined &&
        (typeof updateData.name !== "string" || !updateData.name.trim())
    ) {
        throw new AppError("Client name cannot be empty", 400);
    }

    if (
        updateData.address !== undefined &&
        (typeof updateData.address !== "string" || !updateData.address.trim())
    ) {
        throw new AppError("Client address cannot be empty", 400);
    }

    if (updateData.email !== undefined) {
        const normalized = String(updateData.email || "").trim().toLowerCase();
        updateData.email = normalized;
        if (normalized) {
            const duplicate = await clientRepo.existsWithLoginEmail(normalized, id);
            if (duplicate) {
                throw new AppError("Another client login already uses this email", 409);
            }
        }
    }

    const client = await clientRepo.findByIdAndUpdate(id, { $set: updateData });
    if (!client) throw new AppError("Client not found", 404);
    return client;
};

export const setClientPassword = async (id, { password, mustChangePassword = true }) =>
    setClientPasswordAuth(id, password, { mustChangePassword });

export const toggleClientStatus = async (id, isActive) => {
    const existing = await clientRepo.findByIdWithStatus(id);
    if (!existing) throw new AppError("Client not found", 404);
    if (existing.isDeleted) {
        throw new AppError("Cannot change status of a deleted client", 400);
    }

    const client = await clientRepo.findByIdAndUpdate(
        id,
        { $set: { isActive: Boolean(isActive) } },
        { new: true, runValidators: true }
    );
    return client;
};

export const deleteClientAddress = async (id, { deletedBy = null } = {}) => {
    const existing = await clientRepo.findByIdWithStatus(id);
    if (!existing) throw new AppError("Client not found", 404);
    if (existing.isDeleted) return existing;

    return clientRepo.softDeleteById(id, deletedBy);
};
