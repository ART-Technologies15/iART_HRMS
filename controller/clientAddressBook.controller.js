import mongoose from "mongoose";
import ClientAddressBook from "../models/ClientAddressBook.js";

// ======================================================
// RESPONSE HANDLER
// ======================================================

const sendResponse = (res, status, success, message, data = null) => {
    return res.status(status).json({
        success,
        message,
        ...(data !== null && { data }),
    });
};

// ======================================================
// ADMIN AUTHORIZATION
// ======================================================

const checkAdmin = (req, res) => {
    const user = req.user || req.auth;

    if (!user) {
        sendResponse(res, 401, false, "Authentication required");
        return false;
    }

    if (String(user.role || "").toLowerCase() !== "admin") {
        sendResponse(
            res,
            403,
            false,
            "Only Admin can access the Client Address Book"
        );
        return false;
    }

    return true;
};

// ======================================================
// GET LOGGED-IN USER ID
// ======================================================

const getUserId = (req) => {
    const user = req.user || req.auth;

    return user?._id || user?.id || user?.userId || null;
};

// ======================================================
// ERROR HANDLER
// ======================================================

const handleError = (res, error) => {
    if (
        !(error instanceof mongoose.Error.ValidationError) &&
        !(error instanceof mongoose.Error.CastError) &&
        error.code !== 11000
    ) {
        console.error("[CLIENT_ADDRESS_BOOK_ERROR]", {
            message: error.message,
            name: error.name,
            stack: error.stack,
            timestamp: new Date().toISOString(),
        });
    }

    if (error instanceof mongoose.Error.ValidationError) {
        return sendResponse(
            res,
            400,
            false,
            Object.values(error.errors)
                .map((item) => item.message)
                .join(", ")
        );
    }

    if (error instanceof mongoose.Error.CastError) {
        return sendResponse(res, 400, false, "Invalid ID");
    }

    if (error.code === 11000) {
        return sendResponse(
            res,
            409,
            false,
            "Duplicate record found"
        );
    }

    return sendResponse(
        res,
        500,
        false,
        "Internal server error"
    );
};

// ======================================================
// VALIDATE OBJECT ID
// ======================================================

const validateId = (id) => {
    return mongoose.Types.ObjectId.isValid(id);
};

// ======================================================
// 1. CREATE CLIENT
// POST /api/client-address-book
// ======================================================

export const createClientAddress = async (req, res) => {
    try {
        if (!checkAdmin(req, res)) return;

        const {
            name,
            company,
            address,
            email,
            phone,
        } = req.body;

        if (!name?.trim()) {
            return sendResponse(res, 400, false, "Client name is required");
        }

        if (!address?.trim()) {
            return sendResponse(res, 400, false, "Client address is required");
        }

        const client = await ClientAddressBook.create({
            name,
            company,
            address,
            email,
            phone,
            createdBy: getUserId(req),
        });

        return sendResponse(
            res,
            201,
            true,
            "Client added successfully",
            client
        );
    } catch (error) {
        return handleError(res, error);
    }
};

// ======================================================
// 2. GET ALL CLIENTS
// GET /api/client-address-book
// ======================================================

export const getClientAddresses = async (req, res) => {
    try {
        if (!checkAdmin(req, res)) return;

        const {
            page = 1,
            limit = 10,
            search = "",
        } = req.query;

        const currentPage = Math.max(1, parseInt(page, 10) || 1);
        const perPage = Math.min(100, Math.max(1, parseInt(limit, 10) || 10));

        const filter = {};

        if (search.trim()) {
            const escapedSearch = search
                .trim()
                .replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

            const regex = new RegExp(escapedSearch, "i");

            filter.$or = [
                { name: regex },
                { company: regex },
                { address: regex },
                { email: regex },
                { phone: regex },
            ];
        }

        const [clients, total] = await Promise.all([
            ClientAddressBook.find(filter)
                .populate("createdBy", "name employeeId profilePhoto")
                .sort({ createdAt: -1 })
                .skip((currentPage - 1) * perPage)
                .limit(perPage)
                .lean(),

            ClientAddressBook.countDocuments(filter),
        ]);

        return sendResponse(
            res,
            200,
            true,
            "Client address book fetched successfully",
            {
                clients,
                pagination: {
                    page: currentPage,
                    limit: perPage,
                    total,
                    totalPages: Math.ceil(total / perPage),
                    hasNextPage: currentPage * perPage < total,
                    hasPreviousPage: currentPage > 1,
                },
            }
        );
    } catch (error) {
        return handleError(res, error);
    }
};

// ======================================================
// 3. GET CLIENT BY ID
// GET /api/client-address-book/:id
// ======================================================

export const getClientAddressById = async (req, res) => {
    try {
        if (!checkAdmin(req, res)) return;

        const { id } = req.params;

        if (!validateId(id)) {
            return sendResponse(res, 400, false, "Invalid client ID");
        }

        const client = await ClientAddressBook.findById(id)
            .populate("createdBy", "name employeeId profilePhoto");

        if (!client) {
            return sendResponse(res, 404, false, "Client not found");
        }

        return sendResponse(
            res,
            200,
            true,
            "Client details fetched successfully",
            client
        );
    } catch (error) {
        return handleError(res, error);
    }
};

// ======================================================
// 4. UPDATE CLIENT
// PATCH /api/client-address-book/:id
// ======================================================

export const updateClientAddress = async (req, res) => {
    try {
        if (!checkAdmin(req, res)) return;

        const { id } = req.params;

        if (!validateId(id)) {
            return sendResponse(res, 400, false, "Invalid client ID");
        }

        const allowedFields = [
            "name",
            "company",
            "address",
            "email",
            "phone",
        ];

        const updateData = {};

        allowedFields.forEach((field) => {
            if (req.body[field] !== undefined) {
                updateData[field] = req.body[field];
            }
        });

        if (!Object.keys(updateData).length) {
            return sendResponse(
                res,
                400,
                false,
                "No valid fields provided for update"
            );
        }

        if (
            updateData.name !== undefined &&
            (typeof updateData.name !== "string" || !updateData.name.trim())
        ) {
            return sendResponse(res, 400, false, "Client name cannot be empty");
        }

        if (
            updateData.address !== undefined &&
            (typeof updateData.address !== "string" || !updateData.address.trim())
        ) {
            return sendResponse(res, 400, false, "Client address cannot be empty");
        }

        const client = await ClientAddressBook.findByIdAndUpdate(
            id,
            { $set: updateData },
            {
                new: true,
                runValidators: true,
            }
        ).populate("createdBy", "name employeeId profilePhoto");

        if (!client) {
            return sendResponse(res, 404, false, "Client not found");
        }

        return sendResponse(
            res,
            200,
            true,
            "Client updated successfully",
            client
        );
    } catch (error) {
        return handleError(res, error);
    }
};

// ======================================================
// 5. DELETE CLIENT
// DELETE /api/client-address-book/:id
// ======================================================

export const deleteClientAddress = async (req, res) => {
    try {
        if (!checkAdmin(req, res)) return;

        const { id } = req.params;

        if (!validateId(id)) {
            return sendResponse(res, 400, false, "Invalid client ID");
        }

        const client = await ClientAddressBook.findByIdAndDelete(id);

        if (!client) {
            return sendResponse(res, 404, false, "Client not found");
        }

        return sendResponse(
            res,
            200,
            true,
            "Client deleted successfully"
        );
    } catch (error) {
        return handleError(res, error);
    }
};