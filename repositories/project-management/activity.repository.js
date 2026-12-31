import Activity from "../../models/project-management/Activity.js";

/**
 * Pure data-access methods for the Activity collection.
 */

export const create = (data) => Activity.create(data);

export const insertMany = (docs) =>
    docs.length ? Activity.insertMany(docs) : Promise.resolve([]);

export const findByTask = (taskId, { skip = 0, limit = 20 } = {}) =>
    Activity.find({ task: taskId })
        .populate("actor", "name employeeId profilePhoto")
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .lean();

export const countByTask = (taskId) => Activity.countDocuments({ task: taskId });
