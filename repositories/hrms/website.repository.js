import WebsiteContact from "../../models/hrms/WebsiteContact.js";
import TrainingEnquiry from "../../models/hrms/Training.js";

/**
 * Pure data-access methods for WebsiteContact and TrainingEnquiry collections.
 */

export const createContact = (data) => new WebsiteContact(data).save();

export const countContacts = (query = {}) => WebsiteContact.countDocuments(query);

export const findContactsPaginated = (query, { skip = 0, limit = 10, sort = { createdAt: -1 } } = {}) =>
    WebsiteContact.find(query).sort(sort).skip(skip).limit(limit).lean();

export const createTraining = (data) => TrainingEnquiry.create(data);

export const countTraining = (query = {}) => TrainingEnquiry.countDocuments(query);

export const findTrainingPaginated = (query, { skip = 0, limit = 10, sort = { createdAt: -1 } } = {}) =>
    TrainingEnquiry.find(query)
        .populate("assignedTo", "name email role employeeId")
        .populate("reviewedBy", "name email role employeeId")
        .sort(sort)
        .skip(skip)
        .limit(limit)
        .lean();
