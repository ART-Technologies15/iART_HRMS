import ProjectMember from "../../models/project-management/Projectmember.js";

/**
 * Pure data-access methods for the ProjectMember collection.
 */

export const existsActive = async (projectId, userId) =>
    Boolean(
        await ProjectMember.exists({
            project: projectId,
            user: userId,
            status: "active",
        })
    );

export const existsActiveWithRole = async (projectId, userId, role) =>
    Boolean(
        await ProjectMember.exists({
            project: projectId,
            user: userId,
            role,
            status: "active",
        })
    );

export const findActiveByUser = (userId, select = "project role") =>
    ProjectMember.find({ user: userId, status: "active" }).select(select).lean();

export const findActiveByProject = (projectId, { populateUser = false } = {}) => {
    const query = ProjectMember.find({ project: projectId, status: "active" });
    if (populateUser) {
        query.populate("user", "name employeeId department designation profilePhoto");
    }
    return query.lean();
};

export const findActiveUserIdsByProject = async (projectId, candidateIds) => {
    const rows = await ProjectMember.find({
        project: projectId,
        user: { $in: candidateIds },
        status: "active",
    })
        .select("user")
        .lean();
    return rows.map((r) => String(r.user));
};

export const countActiveByProject = (projectId) =>
    ProjectMember.countDocuments({ project: projectId, status: "active" });

export const insertMany = (docs) => ProjectMember.insertMany(docs);

export const bulkUpsertActive = (operations) =>
    operations.length ? ProjectMember.bulkWrite(operations) : Promise.resolve(null);

export const upsertActiveMember = (projectId, userId, { role, assignedBy, setRoleOnInsertOnly = false }) => {
    const update = {
        $set: {
            status: "active",
            removedAt: null,
            assignedBy,
            ...(role && !setRoleOnInsertOnly ? { role } : {}),
        },
        $setOnInsert: {
            assignedAt: new Date(),
            ...(role && setRoleOnInsertOnly ? { role } : {}),
        },
    };
    return ProjectMember.updateOne(
        { project: projectId, user: userId },
        update,
        { upsert: true }
    );
};

export const deactivateByUsers = (projectId, userIds) =>
    ProjectMember.updateMany(
        { project: projectId, user: { $in: userIds }, status: "active" },
        { $set: { status: "removed", removedAt: new Date() } }
    );

export const deactivateSingle = (projectId, userId) =>
    ProjectMember.findOneAndUpdate(
        { project: projectId, user: userId, status: "active" },
        { $set: { status: "removed", removedAt: new Date() } },
        { new: true }
    );

export const countActiveByProjects = (projectIds) =>
    ProjectMember.aggregate([
        { $match: { project: { $in: projectIds }, status: "active" } },
        { $group: { _id: "$project", count: { $sum: 1 } } },
    ]);
