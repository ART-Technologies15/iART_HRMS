import * as notificationService from "../../services/hrms/notification.service.js";
import { AppError } from "../../utils/AppError.js";

const handleError = (res, label, error, message = "Server error.") => {
    if (error instanceof AppError) {
        return res.status(error.statusCode).json({
            success: false,
            message: error.message,
        });
    }
    console.error(label, error);
    return res.status(500).json({
        success: false,
        message,
        error: error.message,
    });
};

export const createNotification = async (req, res) => {
    try {
        const userId = req?.user?._id || req?.user?.id;
        const notification = await notificationService.createNotification(userId, req.body);

        return res.status(201).json({
            success: true,
            message: "Notification created successfully.",
            notification,
        });
    } catch (error) {
        return handleError(res, "Create Notification Error:", error);
    }
};

export const updateNotification = async (req, res) => {
    try {
        const notification = await notificationService.updateNotification(req.params.id, req.body);

        return res.status(200).json({
            success: true,
            message: "Notification updated successfully.",
            notification,
        });
    } catch (error) {
        return handleError(res, "Update Notification Error:", error);
    }
};

export const getAllNotifications = async (req, res) => {
    try {
        const { notifications, pagination } = await notificationService.getAllNotifications(req.query);

        return res.status(200).json({
            success: true,
            message: "Notifications fetched successfully",
            notifications,
            pagination,
        });
    } catch (error) {
        return handleError(
            res,
            "Get Notifications Error:",
            error,
            "Server error while fetching notifications."
        );
    }
};

export const getActiveNotifications = async (req, res) => {
    try {
        const { notifications, birthdays } =
            await notificationService.getActiveNotificationsAndBirthdays();

        return res.status(200).json({
            success: true,
            count: notifications.length,
            notifications,
            birthdayCount: birthdays.length,
            birthdays,
        });
    } catch (error) {
        return handleError(res, "Get Active Notifications Error:", error);
    }
};

export const inactiveNotification = async (req, res) => {
    try {
        const notification = await notificationService.toggleNotificationStatus(req.params.id);

        return res.status(200).json({
            success: true,
            message: `Notification ${notification.active ? "activated" : "deactivated"} successfully.`,
            notification,
        });
    } catch (error) {
        return handleError(res, "Inactive Notification Error:", error);
    }
};

export const deleteNotification = async (req, res) => {
    try {
        await notificationService.deleteNotification(req.params.id);

        return res.status(200).json({
            success: true,
            message: "Notification deleted successfully.",
        });
    } catch (error) {
        return handleError(res, "Delete Notification Error:", error);
    }
};
