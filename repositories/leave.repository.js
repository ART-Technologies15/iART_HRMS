import Leave from "../models/Leaves.js";
import LeaveBalance from "../models/LeaveBalance.js";

/**
 * Pure data-access methods for Leave and LeaveBalance collections.
 */

export const findById = (id) => Leave.findById(id);

export const find = (filter = {}, { sort = null, populate = null, lean = false } = {}) => {
    const query = Leave.find(filter);
    if (populate) query.populate(populate.path, populate.select);
    if (sort) query.sort(sort);
    if (lean) query.lean();
    return query;
};

export const create = (data) => Leave.create(data);

export const findBalanceByUserId = (userId) => LeaveBalance.findOne({ userId });
