import ClientAddressBook from "../models/ClientAddressBook.js";

/**
 * Pure data-access methods for the ClientAddressBook collection.
 */

export const create = (data) => ClientAddressBook.create(data);

export const findById = (id, populate = null) => {
    const query = ClientAddressBook.findById(id);
    if (populate) query.populate(populate.path, populate.select);
    return query;
};

export const findPaginated = (filter = {}, { skip = 0, limit = 10, sort = { createdAt: -1 } } = {}) =>
    ClientAddressBook.find(filter)
        .populate("createdBy", "name employeeId profilePhoto")
        .sort(sort)
        .skip(skip)
        .limit(limit)
        .lean();

export const countDocuments = (filter = {}) => ClientAddressBook.countDocuments(filter);

export const findByIdAndUpdate = (id, update, options = { new: true, runValidators: true }) =>
    ClientAddressBook.findByIdAndUpdate(id, update, options).populate(
        "createdBy",
        "name employeeId profilePhoto"
    );

export const findByIdAndDelete = (id) => ClientAddressBook.findByIdAndDelete(id);
