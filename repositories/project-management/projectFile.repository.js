import ProjectFile from "../../models/project-management/ProjectFile.js";

/**
 * Pure data-access methods for the ProjectFile collection.
 */

export const exists = (filter) => ProjectFile.exists(filter);

export const create = (data) => ProjectFile.create(data);

export const insertMany = (docs) => ProjectFile.insertMany(docs);

export const populate = (docs, options) => ProjectFile.populate(docs, options);

export const findOne = (filter) => ProjectFile.findOne(filter);

export const findPaginated = (filter, { skip = 0, limit = 20, sort = { createdAt: -1 } } = {}) =>
    ProjectFile.find(filter)
        .populate("uploadedBy", "name employeeId profilePhoto")
        .populate("task", "title")
        .sort(sort)
        .skip(skip)
        .limit(limit);

export const countDocuments = (filter) => ProjectFile.countDocuments(filter);
