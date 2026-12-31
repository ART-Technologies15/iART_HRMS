import * as notificationRepo from "../../repositories/hrms/notification.repository.js";
import * as userRepo from "../../repositories/user.repository.js";
import { buildPaginationMeta } from "../../utils/pagination.js";
import { buildSearchRegex } from "../../utils/request.js";
import { AppError } from "../../utils/AppError.js";

export const createNotification = async (userId, payload) => {
    const { title, body, color, dateFrom, dateTo, active } = payload;

    if (userId) {
        const userExists = await userRepo.findById(userId);
        if (!userExists) {
            throw new AppError("User not found.", 404);
        }
    }

    const fromDate = new Date(dateFrom);
    fromDate.setHours(0, 0, 0, 0);

    const toDate = new Date(dateTo);
    toDate.setHours(23, 59, 59, 999);

    return notificationRepo.create({
        userId: userId || null,
        title,
        body,
        color: color || "#3B82F6",
        dateFrom: fromDate,
        dateTo: toDate,
        active: active ?? true,
    });
};

export const updateNotification = async (id, body) => {
    const notification = await notificationRepo.findById(id);
    if (!notification) {
        throw new AppError("Notification not found.", 404);
    }

    const updateData = { ...body };

    if (updateData.dateFrom) {
        const fromDate = new Date(updateData.dateFrom);
        fromDate.setUTCHours(0, 0, 0, 0);
        updateData.dateFrom = fromDate;
    }

    if (updateData.dateTo) {
        const toDate = new Date(updateData.dateTo);
        toDate.setUTCHours(23, 59, 59, 999);
        updateData.dateTo = toDate;
    }

    Object.assign(notification, updateData);
    await notification.save();
    return notification;
};

export const getAllNotifications = async ({ page = 1, limit = 10, search = "" } = {}) => {
    const query = {};
    if (String(search).trim()) {
        const regex = buildSearchRegex(String(search).trim());
        query.$or = [{ title: regex }, { body: regex }];
    }

    const pageNum = Number(page);
    const limitNum = Number(limit);
    const skip = (pageNum - 1) * limitNum;

    const [notifications, total] = await Promise.all([
        notificationRepo.findPaginated(query, { skip, limit: limitNum }),
        notificationRepo.countDocuments(query),
    ]);

    const formattedNotifications = notifications.map((notification) => ({
        ...notification,
        _id: notification._id.toString(),
    }));

    return {
        notifications: formattedNotifications,
        pagination: buildPaginationMeta(total, pageNum, limitNum),
    };
};

export const getActiveNotificationsAndBirthdays = async () => {
    const today = new Date();
    const notifications = await notificationRepo.findActive(today);

    const month = today.getUTCMonth() + 1;
    const day = today.getUTCDate();

    const birthdays = await userRepo.aggregate([
        {
            $match: {
                isActive: true,
                dateOfBirth: { $ne: null },
            },
        },
        {
            $addFields: {
                birthMonth: { $month: "$dateOfBirth" },
                birthDay: { $dayOfMonth: "$dateOfBirth" },
            },
        },
        {
            $match: {
                birthMonth: month,
                birthDay: day,
            },
        },
        {
            $project: {
                _id: 1,
                name: 1,
                profilePhoto: 1,
                email: 1,
                dateOfBirth: 1,
                department: 1,
                designation: 1,
            },
        },
    ]);

    return { notifications, birthdays };
};

export const toggleNotificationStatus = async (id) => {
    const notification = await notificationRepo.findById(id);
    if (!notification) {
        throw new AppError("Notification not found.", 404);
    }

    notification.active = !notification.active;
    await notification.save();
    return notification;
};

export const deleteNotification = async (id) => {
    const notification = await notificationRepo.findById(id);
    if (!notification) {
        throw new AppError("Notification not found.", 404);
    }

    await notificationRepo.findByIdAndDelete(id);
};
