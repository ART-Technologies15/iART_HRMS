import Feedback from "../../models/hrms/Feedback.js";

/**
 * Pure data-access methods for the Feedback collection.
 */

export const create = (data) => Feedback.create(data);

export const findPaginated = (query, { skip = 0, limit = 10, sort = { createdAt: -1 } } = {}) =>
    Feedback.find(query)
        .select("+reactions +employeeId")
        .sort(sort)
        .skip(skip)
        .limit(limit)
        .lean();

export const countDocuments = (query) => Feedback.countDocuments(query);

export const findOwnedForEdit = (id, employeeId) =>
    Feedback.findOne({ _id: id, employeeId, isRemoved: false }).select(
        "+employeeId +reactions +editHistory"
    );

export const exists = (filter) => Feedback.exists(filter);

export const updateOne = (filter, update, options = undefined) =>
    Feedback.updateOne(filter, update, options);

export const findOneWithReactions = (filter) =>
    Feedback.findOne(filter).select("+reactions +employeeId").lean();

export const findOneAndUpdate = (filter, update) =>
    Feedback.findOneAndUpdate(filter, update);

export const findLiveWithComments = (id) =>
    Feedback.findOne({ _id: id, isRemoved: false }).select("+comments").lean();

export const findByIdWithComments = (id) =>
    Feedback.findById(id).select("+comments").lean();
