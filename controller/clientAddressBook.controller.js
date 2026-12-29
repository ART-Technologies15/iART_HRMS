import mongoose from "mongoose";
import * as clientService from "../services/clientAddressBook.service.js";
import { AppError } from "../utils/AppError.js";
import { getAuthUserId } from "../utils/request.js";

const sendResponse = (res, status, success, message, data = null) =>
    res.status(status).json({
        success,
        message,
        ...(data !== null && { data }),
    });

const handleError = (res, error) => {
    if (error instanceof AppError) {
        return sendResponse(res, error.statusCode, false, error.message);
    }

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
        return sendResponse(res, 409, false, "Duplicate record found");
    }

    return sendResponse(res, 500, false, "Internal server error");
};

export const createClientAddress = async (req, res) => {
    try {
        const client = await clientService.createClientAddress(getAuthUserId(req), req.body);
        return sendResponse(res, 201, true, "Client added successfully", client);
    } catch (error) {
        return handleError(res, error);
    }
};

export const getClientAddresses = async (req, res) => {
    try {
        const data = await clientService.getClientAddresses(req.query);
        return sendResponse(res, 200, true, "Client address book fetched successfully", data);
    } catch (error) {
        return handleError(res, error);
    }
};

export const getClientAddressById = async (req, res) => {
    try {
        const client = await clientService.getClientAddressById(req.params.id);
        return sendResponse(res, 200, true, "Client details fetched successfully", client);
    } catch (error) {
        return handleError(res, error);
    }
};

export const updateClientAddress = async (req, res) => {
    try {
        const client = await clientService.updateClientAddress(req.params.id, req.body);
        return sendResponse(res, 200, true, "Client updated successfully", client);
    } catch (error) {
        return handleError(res, error);
    }
};

export const deleteClientAddress = async (req, res) => {
    try {
        await clientService.deleteClientAddress(req.params.id);
        return sendResponse(res, 200, true, "Client deleted successfully");
    } catch (error) {
        return handleError(res, error);
    }
};
