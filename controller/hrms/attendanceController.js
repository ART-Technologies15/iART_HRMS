import * as attendanceService from "../../services/hrms/attendance.service.js";
import * as regularizationService from "../../services/hrms/regularization.service.js";
import { AppError } from "../../utils/AppError.js";

const handleError = (res, err, logLabel, fallbackMessage, includeError = true) => {
    if (err instanceof AppError) {
        return res.status(err.statusCode).json({
            success: false,
            message: err.message,
        });
    }
    console.error(logLabel, err);
    if (!includeError) {
        return res.status(500).json({ success: false, message: fallbackMessage });
    }
    return res.status(500).json({
        success: false,
        message: fallbackMessage,
        error: err.message,
    });
};

export const punchIn = async (req, res) => {
    try {
        const { punchInTime, autoActions } = await attendanceService.punchIn(req.user.id);
        return res.status(201).json({
            success: true,
            message: "Punch-in successful.",
            punchInTime,
            autoActions,
        });
    } catch (err) {
        return handleError(res, err, "Error in punchIn:", "Server error while punching in.");
    }
};

export const punchOut = async (req, res) => {
    try {
        const totalSeconds = await attendanceService.punchOut(req.user.id);
        return res.status(200).json({
            success: true,
            message: "Punch-out successful.",
            totalSeconds,
        });
    } catch (err) {
        return handleError(res, err, "Error in punchOut:", "Server error while punching out.");
    }
};

export const updateAttendance = async (req, res) => {
    try {
        const reqMeta = {
            ipAddress:
                req.headers["x-forwarded-for"]?.split(",")[0] ||
                req.socket.remoteAddress ||
                req.ip,
            userAgent: req.headers["user-agent"],
        };
        const record = await attendanceService.updateAttendance(req.user, req.body, reqMeta);
        return res.status(200).json({
            success: true,
            message: "Attendance updated successfully.",
            record,
        });
    } catch (err) {
        return handleError(
            res,
            err,
            "Error updating attendance:",
            "Server error while updating attendance."
        );
    }
};

export const getAttendanceRecord = async (req, res) => {
    try {
        const data = await attendanceService.getAttendanceRecord(req.params.userId, req.query);
        return res.status(200).json(data);
    } catch (err) {
        return handleError(
            res,
            err,
            "Error in getAttendanceRecord:",
            "Server error while fetching attendance records."
        );
    }
};

export const getMonthlyWorkingHours = async (req, res) => {
    try {
        const { message, data } = await attendanceService.getMonthlyWorkingHours(
            req.params.userId,
            req.query
        );
        return res.status(200).json({ success: true, message, data });
    } catch (err) {
        return handleError(
            res,
            err,
            "Error in getMonthlyWorkingHours:",
            "Server error while fetching monthly working hours."
        );
    }
};

export const getOntimeandOnLatePercentage = async (req, res) => {
    try {
        const data = await attendanceService.getOntimeAndLatePercentage(
            req.params.userId,
            req.query
        );
        return res.status(200).json({ success: true, data });
    } catch (err) {
        return handleError(
            res,
            err,
            "Error in getOntimeandOnLatePercentage:",
            "Server error while calculating punctuality."
        );
    }
};

export const getDashboardStats = async (req, res) => {
    try {
        const data = await attendanceService.getDashboardStats(req.user, req.params.userId);
        return res.status(200).json({ success: true, data });
    } catch (err) {
        return handleError(
            res,
            err,
            "Error in getDashboardStats:",
            "Server error while fetching dashboard stats.",
            false
        );
    }
};

export const getAttendanceByDateForAdmin = async (req, res) => {
    try {
        const result = await attendanceService.getAttendanceByDateForAdmin(req.params.date);
        return res.status(200).json({ success: true, ...result });
    } catch (err) {
        return handleError(
            res,
            err,
            "Error in getAttendanceByDateForAdmin:",
            "Server error while fetching attendance by date."
        );
    }
};

export const getColleaguesAttendanceByDate = async (req, res) => {
    try {
        const result = await attendanceService.getColleaguesAttendanceByDate(req.user, req.query);
        return res.status(200).json({ success: true, ...result });
    } catch (err) {
        return handleError(
            res,
            err,
            "Error in getColleaguesAttendanceByDate:",
            "Server error while fetching colleagues attendance."
        );
    }
};

export const getTodayAttendanceStatus = async (req, res) => {
    try {
        const status = await attendanceService.getTodayAttendanceStatus(req.user.id);
        return res.status(200).json({ success: true, ...status });
    } catch (err) {
        return handleError(
            res,
            err,
            "Error in getTodayAttendanceStatus:",
            "Server error fetching today's attendance"
        );
    }
};

export const getMonthlyAttendanceForAdmin = async (req, res) => {
    try {
        const result = await attendanceService.getMonthlyAttendanceForAdmin(req.query);
        return res.status(200).json({ success: true, ...result });
    } catch (err) {
        return handleError(
            res,
            err,
            "Error in getMonthlyAttendanceForAdmin:",
            "Server error while fetching monthly attendance."
        );
    }
};

// ----------------------------------Regularization API's-------------------------------------

export const createRegularization = async (req, res) => {
    try {
        const data = await regularizationService.createRegularization(req.user, req.body);
        return res.status(201).json({
            success: true,
            message: "Regularization request submitted successfully.",
            data,
        });
    } catch (err) {
        return handleError(
            res,
            err,
            "Create Regularization Error:",
            "Server error while creating regularization."
        );
    }
};

export const updateRegularization = async (req, res) => {
    try {
        const data = await regularizationService.updateRegularization(
            req.user,
            req.params.regularizationId,
            req.body
        );
        return res.status(200).json({
            success: true,
            message: "Regularization updated successfully.",
            data,
        });
    } catch (err) {
        return handleError(
            res,
            err,
            "Update Regularization Error:",
            "Server error while updating regularization."
        );
    }
};

export const updateRegularizationByAdmin = async (req, res) => {
    try {
        const result = await regularizationService.reviewRegularization(
            req.user,
            req.params.regularizationId,
            req.body
        );

        if (result.partial) {
            return res.status(207).json({
                success: false,
                partial: true,
                message: result.message,
                error: result.error,
            });
        }

        return res.status(200).json({
            success: true,
            message: result.message,
            data: result.data,
        });
    } catch (err) {
        return handleError(
            res,
            err,
            "Update Regularization By Admin Error:",
            "Server error while reviewing regularization request."
        );
    }
};

export const getAllRegularization = async (req, res) => {
    try {
        const result = await regularizationService.getAllRegularization(req.user, req.query);
        return res.status(200).json({ success: true, ...result });
    } catch (err) {
        return handleError(
            res,
            err,
            "Get All Regularization Error:",
            "Server error while fetching regularization requests."
        );
    }
};

export const getRegularizationById = async (req, res) => {
    try {
        const data = await regularizationService.getRegularizationById(
            req.user,
            req.params.regularizationId
        );
        return res.status(200).json({ success: true, data });
    } catch (err) {
        return handleError(
            res,
            err,
            "Get Regularization By Id Error:",
            "Server error while fetching regularization request."
        );
    }
};
