import Project from "../../models/project-management/Project.js";

/**
 * Pure data-access methods for the Project collection.
 */

export const findActiveById = (id, populateFields = null) => {
    const query = Project.findOne({ _id: id, isArchived: false });
    if (populateFields) query.populate(populateFields.path, populateFields.select);
    return query;
};

export const findById = (id) => Project.findById(id);

export const create = (data) => Project.create(data);

export const deleteById = (id) => Project.deleteOne({ _id: id });

export const findByFilter = (filter, { sort = { createdAt: -1 }, skip = 0, limit = 20, populate = null } = {}) => {
    const query = Project.find(filter).sort(sort).skip(skip).limit(limit);
    if (populate) query.populate(populate.path, populate.select);
    return query;
};

export const countByFilter = (filter) => Project.countDocuments(filter);

export const findAllByFilter = (filter, { select = null, sort = { createdAt: -1 }, lean = true } = {}) => {
    const query = Project.find(filter).sort(sort);
    if (select) query.select(select);
    if (lean) query.lean();
    return query;
};

export const aggregate = (pipeline) => Project.aggregate(pipeline);
