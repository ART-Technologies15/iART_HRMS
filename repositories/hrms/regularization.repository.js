import Regularization from "../../models/hrms/Regularization.js";

/**
 * Pure data-access methods for the Regularization collection.
 */

export const create = (data) => Regularization.create(data);

export const findOne = (filter) => Regularization.findOne(filter);

export const findById = (id, { populate = null, lean = false } = {}) => {
    const query = Regularization.findById(id);
    if (populate) query.populate(populate.path, populate.select);
    if (lean) query.lean();
    return query;
};

export const findByUserAndRange = (userId, rangeStart, rangeEnd) =>
    Regularization.find({
        userId,
        attendanceDate: { $gte: rangeStart, $lte: rangeEnd },
    })
        .sort({ createdAt: -1 })
        .lean();

export const aggregate = (pipeline) => Regularization.aggregate(pipeline);
