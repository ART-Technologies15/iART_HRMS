import Task from "../../models/project-management/Task.js";
import { PROJECT_LIMITS } from "../../config/project-management/projectPolicy.js";
import { FALLBACK_STATUS_KEY } from "../../constants/project-management/projectConstants.js";

/**
 * Pure data-access methods for the Task collection.
 */

export const findActiveById = (id, populate = null) => {
    const query = Task.findOne({ _id: id, isArchived: false });
    if (populate) query.populate(populate);
    return query;
};

export const findOneActive = (filter, select = null) => {
    const query = Task.findOne({ ...filter, isArchived: false });
    if (select) query.select(select);
    return query;
};

export const existsActive = async (filter) =>
    Boolean(await Task.exists({ ...filter, isArchived: false }));

export const create = (data) => Task.create(data);

export const findSubtasks = (parentTaskId, extraFilter = {}) =>
    Task.find({ parentTask: parentTaskId, isArchived: false, ...extraFilter })
        .sort({ createdAt: 1 })
        .lean();

export const archiveTaskAndSubtasks = async (task, updatedBy) => {
    task.isArchived = true;
    task.updatedBy = updatedBy;
    await task.save();
    await Task.updateMany({ parentTask: task._id }, { $set: { isArchived: true, updatedBy } });
};

export const archiveByProject = (projectId, updatedBy = null) =>
    Task.updateMany(
        { project: projectId, isArchived: false },
        { $set: { isArchived: true, ...(updatedBy ? { updatedBy } : {}) } }
    );

export const moveStatusToBacklog = (projectId, fromKey, changedBy, session = null) => {
    const options = session ? { session } : {};
    return Task.updateMany(
        { project: projectId, status: fromKey, isArchived: false },
        {
            $set: {
                status: FALLBACK_STATUS_KEY,
                statusKind: "backlog",
                completedAt: null,
                updatedBy: changedBy,
            },
            $push: {
                statusHistory: {
                    $each: [
                        {
                            from: fromKey,
                            to: FALLBACK_STATUS_KEY,
                            changedBy,
                            changedAt: new Date(),
                            remark: "Status removed",
                        },
                    ],
                    $slice: -PROJECT_LIMITS.TASK_HISTORY_SLICE,
                },
            },
        },
        options
    );
};

export const updateStatusWithHistory = (
    taskId,
    { from, to, statusKind, completedAt, changedBy, remark }
) =>
    Task.findOneAndUpdate(
        { _id: taskId, isArchived: false },
        {
            $set: {
                status: to,
                statusKind,
                completedAt,
                updatedBy: changedBy,
            },
            $push: {
                statusHistory: {
                    $each: [
                        {
                            from,
                            to,
                            changedBy,
                            changedAt: new Date(),
                            remark: remark || "",
                        },
                    ],
                    $slice: -PROJECT_LIMITS.TASK_HISTORY_SLICE,
                },
            },
        },
        { new: true }
    );

export const getSubtaskCounts = async (taskIds, extraFilter = {}) => {
    if (!taskIds.length) return {};
    const rows = await Task.aggregate([
        { $match: { parentTask: { $in: taskIds }, isArchived: false, ...extraFilter } },
        {
            $group: {
                _id: "$parentTask",
                total: { $sum: 1 },
                done: {
                    $sum: { $cond: [{ $eq: ["$statusKind", "done"] }, 1, 0] },
                },
            },
        },
    ]);
    return Object.fromEntries(
        rows.map((r) => [String(r._id), { total: r.total, done: r.done }])
    );
};

export const getProjectTaskStats = (projectId, extraFilter = {}) =>
    Task.aggregate([
        { $match: { project: projectId, isArchived: false, ...extraFilter } },
        { $group: { _id: "$status", count: { $sum: 1 } } },
    ]);

export const getCountsByProjects = (projectIds, extraFilter = {}) =>
    Task.aggregate([
        { $match: { project: { $in: projectIds }, isArchived: false, ...extraFilter } },
        {
            $group: {
                _id: "$project",
                total: { $sum: 1 },
                done: {
                    $sum: { $cond: [{ $eq: ["$statusKind", "done"] }, 1, 0] },
                },
                cancelled: {
                    $sum: { $cond: [{ $eq: ["$statusKind", "cancelled"] }, 1, 0] },
                },
            },
        },
    ]);

export const aggregate = (pipeline) => Task.aggregate(pipeline);
