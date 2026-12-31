import * as clientService from "../../services/hrms/clientAddressBook.service.js";
import { AppError } from "../../utils/AppError.js";

const handleError = (res, err, logLabel, fallbackMessage) => {
    if (err instanceof AppError) {
        return res.status(err.statusCode).json({
            success: false,
            message: err.message,
        });
    }
    console.error(logLabel, err);
    return res.status(500).json({
        success: false,
        message: fallbackMessage,
        error: err.message,
    });
};

export const createClientAddress = async (req, res) => {
    try {
        const client = await clientService.createClientAddress(req.user._id, req.body);
        return res.status(201).json({
            success: true,
            message: "Client created successfully",
            data: client,
        });
    } catch (error) {
        return handleError(
            res,
            error,
            "Error creating client address:",
            "Failed to create client"
        );
    }
};

export const getClientAddresses = async (req, res) => {
    try {
        const data = await clientService.getClientAddresses(req.query);
        return res.status(200).json({
            success: true,
            message: "Clients fetched successfully",
            data,
        });
    } catch (error) {
        return handleError(
            res,
            error,
            "Error fetching client addresses:",
            "Failed to fetch clients"
        );
    }
};

export const getClientAddressById = async (req, res) => {
    try {
        const client = await clientService.getClientAddressById(req.params.id);
        return res.status(200).json({
            success: true,
            message: "Client fetched successfully",
            data: client,
        });
    } catch (error) {
        return handleError(
            res,
            error,
            "Error fetching client address:",
            "Failed to fetch client"
        );
    }
};

export const updateClientAddress = async (req, res) => {
    try {
        const client = await clientService.updateClientAddress(req.params.id, req.body);
        return res.status(200).json({
            success: true,
            message: "Client updated successfully",
            data: client,
        });
    } catch (error) {
        return handleError(
            res,
            error,
            "Error updating client address:",
            "Failed to update client"
        );
    }
};

export const setClientPassword = async (req, res) => {
    try {
        const client = await clientService.setClientPassword(req.params.id, req.body);
        return res.status(200).json({
            success: true,
            message: "Client password updated successfully",
            data: client,
        });
    } catch (error) {
        return handleError(
            res,
            error,
            "Error setting client password:",
            "Failed to set client password"
        );
    }
};

export const toggleClientStatus = async (req, res) => {
    try {
        const client = await clientService.toggleClientStatus(req.params.id, req.body.isActive);
        return res.status(200).json({
            success: true,
            message: `Client ${client.isActive ? "activated" : "deactivated"} successfully`,
            data: client,
        });
    } catch (error) {
        return handleError(
            res,
            error,
            "Error updating client status:",
            "Failed to update client status"
        );
    }
};

export const deleteClientAddress = async (req, res) => {
    try {
        const client = await clientService.deleteClientAddress(req.params.id, {
            deletedBy: req.user?._id || null,
        });
        return res.status(200).json({
            success: true,
            message: "Client deleted successfully",
            data: client,
        });
    } catch (error) {
        return handleError(
            res,
            error,
            "Error deleting client address:",
            "Failed to delete client"
        );
    }
};
