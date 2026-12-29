import * as clientRepo from "../repositories/clientAddressBook.repository.js";
import { buildPaginationMeta } from "../utils/pagination.js";
import { buildSearchRegex } from "../utils/request.js";
import { AppError } from "../utils/AppError.js";

const ALLOWED_UPDATE_FIELDS = ["name", "company", "address", "email", "phone"];

export const createClientAddress = async (userId, { name, company, address, email, phone }) =>
    clientRepo.create({
        name,
        company,
        address,
        email,
        phone,
        createdBy: userId,
    });

export const getClientAddresses = async ({ page = 1, limit = 10, search = "" } = {}) => {
    const currentPage = Math.max(1, parseInt(page, 10) || 1);
    const perPage = Math.min(100, Math.max(1, parseInt(limit, 10) || 10));

    const filter = {};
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
    return client;
};

export const updateClientAddress = async (id, body) => {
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

    const client = await clientRepo.findByIdAndUpdate(id, { $set: updateData });
    if (!client) throw new AppError("Client not found", 404);
    return client;
};

export const deleteClientAddress = async (id) => {
    const client = await clientRepo.findByIdAndDelete(id);
    if (!client) throw new AppError("Client not found", 404);
};
