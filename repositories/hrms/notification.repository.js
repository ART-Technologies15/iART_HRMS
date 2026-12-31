import Notification from "../../models/hrms/Notification.js";

/**
 * Pure data-access methods for the Notification collection.
 */

export const create = (data) => Notification.create(data);

export const findById = (id) => Notification.findById(id);

export const findByIdAndDelete = (id) => Notification.findByIdAndDelete(id);

export const findPaginated = (query = {}, { skip = 0, limit = 10, sort = { createdAt: -1 } } = {}) =>
    Notification.find(query)
        .populate("userId", "name email")
        .sort(sort)
        .skip(skip)
        .limit(limit)
        .lean();

export const countDocuments = (query = {}) => Notification.countDocuments(query);

export const findActive = (now = new Date()) =>
    Notification.find({
        active: true,
        dateFrom: { $lte: now },
        dateTo: { $gte: now },
    }).sort({ createdAt: -1 });
