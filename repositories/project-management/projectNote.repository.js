import ProjectNote from "../../models/project-management/ProjectNote.js";

/**
 * Pure data-access methods for the ProjectNote collection.
 */

export const create = (data) => ProjectNote.create(data);

export const findOne = (filter) => ProjectNote.findOne(filter);

export const findOneAndDelete = (filter) => ProjectNote.findOneAndDelete(filter);

export const findPaginated = (
    filter,
    { skip = 0, limit = 20, sort = { isPinned: -1, updatedAt: -1 } } = {}
) =>
    ProjectNote.find(filter)
        .populate("task", "title")
        .sort(sort)
        .skip(skip)
        .limit(limit);

export const countDocuments = (filter) => ProjectNote.countDocuments(filter);
