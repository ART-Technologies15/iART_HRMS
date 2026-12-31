import Attendance from "../../models/hrms/Attendance.js";

/**
 * Pure data-access methods for the Attendance collection.
 */

export const findOneByUser = (userId, { select = null, lean = false } = {}) => {
    const query = Attendance.findOne({ userId });
    if (select) query.select(select);
    if (lean) query.lean();
    return query;
};

export const findByUsers = (userIds, { lean = true } = {}) => {
    const query = Attendance.find({ userId: { $in: userIds } });
    return lean ? query.lean() : query;
};

export const create = (data) => Attendance.create(data);

export const build = (data) => new Attendance(data);
