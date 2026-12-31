import CareerPost from "../../models/hrms/CareerPost.js";
import CareerApplication from "../../models/hrms/CareerApplication.js";

/**
 * Pure data-access methods for CareerPost and CareerApplication collections.
 */

export const createPost = (data) => CareerPost.create(data);

export const findPostById = (id, { select = null, populate = null, lean = false } = {}) => {
    const query = CareerPost.findById(id);
    if (select) query.select(select);
    if (Array.isArray(populate)) {
        for (const p of populate) query.populate(p.path, p.select);
    }
    if (lean) query.lean();
    return query;
};

export const findPostsPaginated = (
    query,
    { select = null, populate = null, skip = 0, limit = 10, sort = { createdAt: -1 } } = {}
) => {
    const q = CareerPost.find(query);
    if (select) q.select(select);
    if (Array.isArray(populate)) {
        for (const p of populate) q.populate(p.path, p.select);
    }
    return q.sort(sort).skip(skip).limit(limit).lean();
};

export const countPosts = (query = {}) => CareerPost.countDocuments(query);

export const findApplicationsByPost = (careerPostId) =>
    CareerApplication.find({ careerPost: careerPostId })
        .populate("assignedTo", "name email role employeeId")
        .populate("reviewedBy", "name email role employeeId")
        .sort({ createdAt: -1 })
        .lean();

export const findApplicationById = (id, { populate = null, lean = false } = {}) => {
    const q = CareerApplication.findById(id);
    if (Array.isArray(populate)) {
        for (const p of populate) q.populate(p.path, p.select);
    }
    if (lean) q.lean();
    return q;
};

export const findOneApplication = (filter) => CareerApplication.findOne(filter);

export const createApplication = (data) => CareerApplication.create(data);
