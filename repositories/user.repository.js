import User from "../models/Users.js";

/**
 * Pure data-access methods for the User collection.
 */

export const findById = (id, { select = null, lean = false } = {}) => {
    const query = User.findById(id);
    if (select) query.select(select);
    if (lean) query.lean();
    return query;
};

export const findOne = (filter, { select = null, lean = false } = {}) => {
    const query = User.findOne(filter);
    if (select) query.select(select);
    if (lean) query.lean();
    return query;
};

export const find = (filter = {}, { select = null, sort = null, skip = 0, limit = 0, lean = false } = {}) => {
    const query = User.find(filter);
    if (select) query.select(select);
    if (sort) query.sort(sort);
    if (skip > 0) query.skip(skip);
    if (limit > 0) query.limit(limit);
    if (lean) query.lean();
    return query;
};

export const countDocuments = (filter = {}) => User.countDocuments(filter);

export const exists = (filter) => User.exists(filter);

export const create = (data) => User.create(data);

export const findByIdAndUpdate = (id, update, options = { new: true }) =>
    User.findByIdAndUpdate(id, update, options);

export const findByIdAndDelete = (id) => User.findByIdAndDelete(id);

export const aggregate = (pipeline) => User.aggregate(pipeline);
