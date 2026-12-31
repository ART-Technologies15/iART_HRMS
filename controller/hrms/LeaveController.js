import * as leaveService from "../../services/hrms/leave.service.js";
import { AppError } from "../../utils/AppError.js";

const handleLeaveError = (res, err, logLabel, fallbackMessage) => {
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

export const ApplyLeave = async (req, res) => {
    try {
        const { leave, message } = await leaveService.applyLeave(req.user, req.body);
        return res.status(201).json({
            success: true,
            message,
            leave,
        });
    } catch (err) {
        return handleLeaveError(
            res,
            err,
            "Error in ApplyLeave:",
            "Server error while applying leave."
        );
    }
};

export const updateLeaveStatus = async (req, res) => {
    try {
        const { leave, message } = await leaveService.updateLeaveStatus(
            req.user,
            req.params.leaveId,
            req.body
        );
        return res.status(200).json({
            success: true,
            message,
            leave,
        });
    } catch (err) {
        return handleLeaveError(
            res,
            err,
            "Error updating leave:",
            "Server error while updating leave"
        );
    }
};

export const updatePendingLeave = async (req, res) => {
    try {
        const leave = await leaveService.updatePendingLeave(
            req.user,
            req.params.leaveId,
            req.body
        );
        return res.status(200).json({
            success: true,
            message: "Leave request updated successfully",
            leave,
        });
    } catch (err) {
        return handleLeaveError(res, err, "Error updating leave:", "Server error");
    }
};

export const getMyLeaves = async (req, res) => {
    try {
        const data = await leaveService.getMyLeaves(req.user, req.params.userId, req.query);
        return res.status(200).json({
            success: true,
            message: "Leave records fetched successfully.",
            ...data,
        });
    } catch (err) {
        return handleLeaveError(
            res,
            err,
            "Error fetching leaves:",
            "Server error while fetching leaves."
        );
    }
};

export const getLeavesForAdmin = async (req, res) => {
    try {
        const leaves = await leaveService.getLeavesForAdmin(req.query);
        return res.status(200).json({
            success: true,
            count: leaves.length,
            leaves,
        });
    } catch (err) {
        return handleLeaveError(
            res,
            err,
            "Error fetching admin leave records:",
            "Server error while fetching leave records."
        );
    }
};

export const getLeavesByDate = async (req, res) => {
    try {
        const result = await leaveService.getLeavesByDate(req.user, req.query);
        if (result.empty) {
            return res.status(200).json({
                success: true,
                message: "No leave records found for the given date and filters.",
                count: 0,
                leaves: [],
            });
        }
        return res.status(200).json({
            success: true,
            message: "Leave records fetched successfully for the given date.",
            date: result.date,
            count: result.leaves.length,
            summary: result.summary,
            leaves: result.leaves,
        });
    } catch (err) {
        return handleLeaveError(
            res,
            err,
            "Error fetching leaves by date:",
            "Server error while fetching leaves by date."
        );
    }
};

export const getMyLeaveSummary = async (req, res) => {
    try {
        const summary = await leaveService.getMyLeaveSummary(req.user, req.params.userId);
        return res.status(200).json({
            success: true,
            message: "Leave summary fetched successfully.",
            summary,
        });
    } catch (err) {
        return handleLeaveError(
            res,
            err,
            "Error fetching leave summary:",
            "Server error while fetching leave summary."
        );
    }
};

export const getLeaveBalance = async (req, res) => {
    try {
        const balance = await leaveService.getLeaveBalance(req.user, req.params.userId);
        return res.status(200).json({
            success: true,
            message: "Leave balance fetched successfully.",
            balance,
        });
    } catch (err) {
        return handleLeaveError(
            res,
            err,
            "Error fetching leave balance:",
            "Server error while fetching leave balance."
        );
    }
};
