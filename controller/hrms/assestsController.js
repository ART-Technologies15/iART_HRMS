import * as assetService from "../../services/hrms/asset.service.js";
import { AppError } from "../../utils/AppError.js";

const handleServerErrWithField = (res, err, fallbackMessage = "Server Error", log = true) => {
    if (err instanceof AppError) {
        return res.status(err.statusCode).json({ success: false, message: err.message });
    }
    if (log) console.error(err);
    return res.status(500).json({
        success: false,
        message: fallbackMessage,
        error: err.message,
    });
};

const handleMessageOnlyErr = (res, err) => {
    if (err instanceof AppError) {
        return res.status(err.statusCode).json({ success: false, message: err.message });
    }
    return res.status(500).json({
        success: false,
        message: err.message,
    });
};

/* ==========================================================
   INVENTORY
   ========================================================== */

export const createAsset = async (req, res) => {
    try {
        const asset = await assetService.createAsset(req.body);
        return res.status(201).json({
            success: true,
            message: "Asset created successfully.",
            asset,
        });
    } catch (err) {
        if (!(err instanceof AppError)) console.error("Create Asset Error:", err);
        return handleServerErrWithField(res, err, "Server Error", false);
    }
};

export const getAllAssets = async (req, res) => {
    try {
        const { assets, pagination } = await assetService.getAllAssets(req.query);
        return res.status(200).json({
            success: true,
            message: "Assets fetched successfully.",
            assets,
            pagination,
        });
    } catch (err) {
        return handleServerErrWithField(res, err);
    }
};

export const getAssetById = async (req, res) => {
    try {
        const asset = await assetService.getAssetById(req.params.id);
        return res.status(200).json({ success: true, asset });
    } catch (err) {
        return handleServerErrWithField(res, err);
    }
};

export const updateAsset = async (req, res) => {
    try {
        const asset = await assetService.updateAsset(req.params.id, req.body);
        return res.status(200).json({
            success: true,
            message: "Asset updated successfully.",
            asset,
        });
    } catch (err) {
        return handleServerErrWithField(res, err);
    }
};

export const deleteAsset = async (req, res) => {
    try {
        await assetService.deleteAsset(req.params.id);
        return res.status(200).json({
            success: true,
            message: "Asset deleted successfully.",
        });
    } catch (err) {
        return handleServerErrWithField(res, err);
    }
};

export const toggleAssetStatus = async (req, res) => {
    try {
        const asset = await assetService.toggleAssetStatus(req.params.id);
        return res.status(200).json({
            success: true,
            message: `Asset ${asset.isActive ? "activated" : "deactivated"} successfully.`,
            asset,
        });
    } catch (err) {
        return handleServerErrWithField(res, err);
    }
};

/* ==========================================================
   ASSIGNMENTS
   ========================================================== */

export const assignAsset = async (req, res) => {
    try {
        const assignment = await assetService.assignAsset(req.params.id, req.user._id, req.body);
        return res.status(201).json({
            success: true,
            message: "Asset assigned successfully",
            assignment,
        });
    } catch (err) {
        return handleServerErrWithField(res, err, "Error assigning asset");
    }
};

export const returnAsset = async (req, res) => {
    try {
        await assetService.returnAsset(req.params.id, req.user._id, req.body);
        return res.status(200).json({
            success: true,
            message: "Asset returned successfully",
        });
    } catch (err) {
        return handleServerErrWithField(res, err, "Error returning asset");
    }
};

export const transferAsset = async (req, res) => {
    try {
        const assignment = await assetService.transferAsset(req.user._id, req.body);
        return res.status(200).json({
            success: true,
            message: "Asset transferred successfully",
            assignment,
        });
    } catch (err) {
        return handleServerErrWithField(res, err, "Error transferring asset", false);
    }
};

/* ==========================================================
   REPORTS / HISTORY / DASHBOARD
   ========================================================== */

export const getAssignedAssets = async (req, res) => {
    try {
        const { assignments, pagination } = await assetService.getAssignedAssets(req.query);
        return res.status(200).json({ success: true, assignments, pagination });
    } catch (err) {
        return handleMessageOnlyErr(res, err);
    }
};

export const getEmployeeAssets = async (req, res) => {
    try {
        const data = await assetService.getEmployeeAssets(req.params.employeeId, req.query);
        return res.status(200).json({ success: true, ...data });
    } catch (err) {
        return handleMessageOnlyErr(res, err);
    }
};

export const getAssetHistory = async (req, res) => {
    try {
        const { asset, history } = await assetService.getAssetHistory(req.params.id);
        return res.status(200).json({ success: true, asset, history });
    } catch (err) {
        return handleMessageOnlyErr(res, err);
    }
};

export const getAssetDashboard = async (req, res) => {
    try {
        const dashboard = await assetService.getAssetDashboard();
        return res.status(200).json({ success: true, dashboard });
    } catch (err) {
        return handleMessageOnlyErr(res, err);
    }
};
