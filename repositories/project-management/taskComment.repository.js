import TaskComment from "../../models/project-management/Taskcomment.js";

/**
 * Pure data-access methods for the TaskComment collection.
 */

export const create = (data) => TaskComment.create(data);

export const findActiveByTask = (taskId, { skip = 0, limit = 20, extraFilter = {} } = {}) =>
    TaskComment.find({ task: taskId, isDeleted: false, ...extraFilter })
        .populate("user", "name employeeId profilePhoto")
        .populate("client", "name company email")
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .lean();

export const countActiveByTask = (taskId, extraFilter = {}) =>
    TaskComment.countDocuments({ task: taskId, isDeleted: false, ...extraFilter });

export const findActiveByIdAndTask = (commentId, taskId) =>
    TaskComment.findOne({ _id: commentId, task: taskId, isDeleted: false });

export const softDelete = (comment) => {
    comment.isDeleted = true;
    return comment.save();
};

export const getCountsByTasks = async (taskIds, extraFilter = {}) => {
    if (!taskIds.length) return {};
    const rows = await TaskComment.aggregate([
        { $match: { task: { $in: taskIds }, isDeleted: false, ...extraFilter } },
        { $group: { _id: "$task", count: { $sum: 1 } } },
    ]);
    return Object.fromEntries(rows.map((r) => [String(r._id), r.count]));
};
