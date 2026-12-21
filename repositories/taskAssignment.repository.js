import TaskAssignment from "../models/Taskassignment.js";

/**
 * Pure data-access methods for the TaskAssignment collection.
 */

export const findActiveByTask = (taskId, { populateUsers = false } = {}) => {
    const query = TaskAssignment.find({ task: taskId, isActive: true }).sort({ assignedAt: 1 });
    if (populateUsers) {
        query
            .populate("user", "name employeeId profilePhoto")
            .populate("assignedBy", "name employeeId profilePhoto");
    }
    return query.lean();
};

export const findActiveByTasks = (taskIds) => {
    if (!taskIds.length) return Promise.resolve([]);
    return TaskAssignment.find({ task: { $in: taskIds }, isActive: true })
        .populate("user", "name employeeId profilePhoto")
        .populate("assignedBy", "name employeeId")
        .sort({ assignedAt: 1 })
        .lean();
};

export const existsActive = async (taskId, userId) =>
    Boolean(await TaskAssignment.exists({ task: taskId, user: userId, isActive: true }));

export const findTaskIdsByUser = async (userId, projectIds = null) => {
    const filter = { user: userId, isActive: true };
    if (projectIds) filter.project = { $in: projectIds };
    const rows = await TaskAssignment.find(filter).select("task project").lean();
    return rows;
};

export const findActiveByProjectAndUser = (projectId, userId) =>
    TaskAssignment.find({ project: projectId, user: userId, isActive: true }).lean();

export const bulkUpsertActive = (taskId, projectId, userIds, assignedBy) => {
    if (!userIds.length) return Promise.resolve(null);
    const now = new Date();
    return TaskAssignment.bulkWrite(
        userIds.map((uid) => ({
            updateOne: {
                filter: { task: taskId, user: uid },
                update: {
                    $set: {
                        project: projectId,
                        isActive: true,
                        assignedBy,
                        assignedAt: now,
                        unassignedBy: null,
                        unassignedAt: null,
                    },
                },
                upsert: true,
            },
        }))
    );
};

export const deactivateOne = (taskId, userId, unassignedBy) =>
    TaskAssignment.findOneAndUpdate(
        { task: taskId, user: userId, isActive: true },
        {
            $set: {
                isActive: false,
                unassignedBy,
                unassignedAt: new Date(),
            },
        },
        { new: true }
    );

export const deactivateMultipleForTask = (taskId, userIds, unassignedBy) => {
    if (!userIds.length) return Promise.resolve({ modifiedCount: 0 });
    return TaskAssignment.updateMany(
        { task: taskId, user: { $in: userIds }, isActive: true },
        {
            $set: {
                isActive: false,
                unassignedBy,
                unassignedAt: new Date(),
            },
        }
    );
};

export const deactivateForProjectUser = (projectId, userId, unassignedBy) =>
    TaskAssignment.updateMany(
        { project: projectId, user: userId, isActive: true },
        {
            $set: {
                isActive: false,
                unassignedBy,
                unassignedAt: new Date(),
            },
        }
    );

export const deactivateForProjectUsers = (projectId, userIds, unassignedBy) => {
    if (!userIds.length) return Promise.resolve({ modifiedCount: 0 });
    return TaskAssignment.updateMany(
        { project: projectId, user: { $in: userIds }, isActive: true },
        {
            $set: {
                isActive: false,
                unassignedBy,
                unassignedAt: new Date(),
            },
        }
    );
};

export const countMyTasksByProjects = (userId, projectIds) =>
    TaskAssignment.aggregate([
        {
            $match: {
                user: userId,
                project: { $in: projectIds },
                isActive: true,
            },
        },
        {
            $lookup: {
                from: "tasks",
                localField: "task",
                foreignField: "_id",
                as: "taskDoc",
            },
        },
        { $unwind: "$taskDoc" },
        { $match: { "taskDoc.isArchived": false } },
        {
            $group: {
                _id: "$project",
                mine: { $sum: 1 },
                mineDone: {
                    $sum: {
                        $cond: [{ $eq: ["$taskDoc.statusKind", "done"] }, 1, 0],
                    },
                },
            },
        },
    ]);
