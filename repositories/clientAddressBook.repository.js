import ClientAddressBook from "../models/ClientAddressBook.js";

/**
 * Pure data-access methods for the ClientAddressBook collection.
 * passwordHash is excluded from all default reads/updates.
 */

export const create = (data) => ClientAddressBook.create(data);

export const findById = (id, populate = null) => {
    const query = ClientAddressBook.findById(id).select("-passwordHash");
    if (populate) query.populate(populate.path, populate.select);
    return query;
};

export const findByIdWithStatus = (id) =>
    ClientAddressBook.findById(id).select("-passwordHash");

export const findByIdForAuth = (id, { includePassword = false } = {}) => {
    const query = ClientAddressBook.findById(id);
    return includePassword ? query.select("+passwordHash") : query.select("-passwordHash");
};

export const findForAuthByEmail = (email) =>
    ClientAddressBook.findOne({
        email: String(email || "").trim().toLowerCase(),
        isActive: { $ne: false },
        isDeleted: { $ne: true },
    }).select("+passwordHash");

export const existsWithLoginEmail = (email, excludeId = null) => {
    const filter = {
        email: String(email || "").trim().toLowerCase(),
        passwordHash: { $type: "string" },
    };
    if (excludeId) filter._id = { $ne: excludeId };
    return ClientAddressBook.exists(filter);
};

export const findPaginated = (filter = {}, { skip = 0, limit = 10, sort = { createdAt: -1 } } = {}) =>
    ClientAddressBook.find(filter)
        .select("-passwordHash")
        .populate("createdBy", "name employeeId profilePhoto")
        .populate("deletedBy", "name employeeId profilePhoto")
        .sort(sort)
        .skip(skip)
        .limit(limit)
        .lean();

export const countDocuments = (filter = {}) => ClientAddressBook.countDocuments(filter);

export const findByIdAndUpdate = (id, update, options = { new: true, runValidators: true }) =>
    ClientAddressBook.findByIdAndUpdate(id, update, options)
        .select("-passwordHash")
        .populate("createdBy", "name employeeId profilePhoto")
        .populate("deletedBy", "name employeeId profilePhoto");

export const softDeleteById = (id, deletedBy = null) =>
    ClientAddressBook.findByIdAndUpdate(
        id,
        {
            $set: {
                isDeleted: true,
                isActive: false,
                deletedAt: new Date(),
                deletedBy,
            },
        },
        { new: true, runValidators: true }
    )
        .select("-passwordHash")
        .populate("createdBy", "name employeeId profilePhoto")
        .populate("deletedBy", "name employeeId profilePhoto");
