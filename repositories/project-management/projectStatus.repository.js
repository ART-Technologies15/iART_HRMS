import ProjectStatus from "../../models/project-management/ProjectStatus.js";

/**
 * Pure data-access methods for the ProjectStatus collection.
 */

export const findByProject = (projectId, { includeRemoved = false, populateActors = false } = {}) => {
    const filter = { project: projectId };
    if (!includeRemoved) filter.isActive = true;

    const query = ProjectStatus.find(filter).sort({ isActive: -1, order: 1, createdAt: 1 });
    if (populateActors) {
        query
            .populate("createdBy", "name employeeId profilePhoto")
            .populate("removedBy", "name employeeId profilePhoto");
    }
    return query.lean();
};

export const findActiveByProject = (projectId) =>
    ProjectStatus.find({ project: projectId, isActive: true })
        .sort({ order: 1, createdAt: 1 })
        .lean();

export const findActiveByProjects = (projectIds) =>
    ProjectStatus.find({ project: { $in: projectIds }, isActive: true })
        .sort({ order: 1, createdAt: 1 })
        .lean();

export const findOneByKey = (projectId, key) =>
    ProjectStatus.findOne({ project: projectId, key });

export const findActiveByKey = (projectId, key) =>
    ProjectStatus.findOne({ project: projectId, key, isActive: true }).lean();

export const findFirstActiveByKind = (projectId, kind) =>
    ProjectStatus.findOne({ project: projectId, kind, isActive: true })
        .sort({ order: 1, createdAt: 1 })
        .lean();

export const countByProject = (projectId) =>
    ProjectStatus.countDocuments({ project: projectId });

export const countActiveByProject = (projectId) =>
    ProjectStatus.countDocuments({ project: projectId, isActive: true });

export const getMaxOrder = async (projectId) => {
    const doc = await ProjectStatus.findOne({ project: projectId })
        .sort({ order: -1 })
        .select("order")
        .lean();
    return doc ? doc.order : -1;
};

export const insertMany = (docs) => ProjectStatus.insertMany(docs);

export const create = (doc) => ProjectStatus.create(doc);

export const markRemoved = (projectId, key, removedBy, session = null) => {
    const options = { new: true };
    if (session) options.session = session;
    return ProjectStatus.findOneAndUpdate(
        { project: projectId, key, isActive: true },
        {
            $set: {
                isActive: false,
                removedBy,
                removedAt: new Date(),
            },
        },
        options
    );
};

export const bulkUpdateOrders = (projectId, orderedKeys) => {
    if (!orderedKeys.length) return Promise.resolve(null);
    return ProjectStatus.bulkWrite(
        orderedKeys.map((key, index) => ({
            updateOne: {
                filter: { project: projectId, key, isActive: true },
                update: { $set: { order: index } },
            },
        }))
    );
};
