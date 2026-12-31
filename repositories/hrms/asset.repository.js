import AssetInventory from "../../models/hrms/AssetInventory.js";
import AssetAssignment from "../../models/hrms/AssetAssignment.js";

/**
 * Pure data-access methods for AssetInventory and AssetAssignment collections.
 */

export const findInventoryOne = (filter, { lean = false, session = null } = {}) => {
    const query = AssetInventory.findOne(filter);
    if (session) query.session(session);
    if (lean) query.lean();
    return query;
};

export const findInventoryById = (id, { populate = null, lean = false, session = null } = {}) => {
    const query = AssetInventory.findById(id);
    if (session) query.session(session);
    if (populate) query.populate(populate.path, populate.select);
    if (lean) query.lean();
    return query;
};

export const createInventory = (data) => AssetInventory.create(data);

export const findInventoryPaginated = (query, { skip = 0, limit = 10, sort = { createdAt: -1 } } = {}) =>
    AssetInventory.find(query)
        .populate("currentAssignedTo", "employeeId name designation department profilePhoto role")
        .sort(sort)
        .skip(skip)
        .limit(limit)
        .lean();

export const countInventory = (query = {}) => AssetInventory.countDocuments(query);

export const deleteInventoryById = (id) => AssetInventory.findByIdAndDelete(id);

export const createAssignment = (data, options = undefined) =>
    options ? AssetAssignment.create([data], options) : AssetAssignment.create(data);

export const findActiveAssignment = (assetId, { session = null } = {}) => {
    const query = AssetAssignment.findOne({ assetId, assignmentStatus: "Assigned" });
    if (session) query.session(session);
    return query;
};

export const deleteAssignmentsByAssetId = (assetId) =>
    AssetAssignment.deleteMany({ assetId });

export const findAssignedPaginated = (assignmentQuery, assetMatch, employeeMatch, { skip = 0, limit = 10 } = {}) =>
    AssetAssignment.find(assignmentQuery)
        .populate({ path: "assetId", match: assetMatch })
        .populate({
            path: "employeeId",
            match: employeeMatch,
            select: "employeeId name department designation",
        })
        .populate("assignedBy", "name")
        .sort({ assignedDate: -1 })
        .skip(skip)
        .limit(limit)
        .lean();

export const countAssignments = (filter = {}) => AssetAssignment.countDocuments(filter);

export const findEmployeeAssignments = (query, search) =>
    AssetAssignment.find(query)
        .populate({
            path: "assetId",
            match: search
                ? {
                    $or: [
                        { assetName: { $regex: search, $options: "i" } },
                        { assetCode: { $regex: search, $options: "i" } },
                        { serialNumber: { $regex: search, $options: "i" } },
                        { category: { $regex: search, $options: "i" } },
                        { brand: { $regex: search, $options: "i" } },
                        { model: { $regex: search, $options: "i" } },
                    ],
                }
                : {},
            select: "assetCode assetName category brand model serialNumber condition",
        })
        .populate("assignedBy", "name")
        .populate("receivedBy", "name")
        .sort({ assignedDate: -1 })
        .lean();

export const findAssetHistory = (assetId) =>
    AssetAssignment.find({ assetId })
        .populate("employeeId", "employeeId name department designation profilePhoto role")
        .populate("assignedBy", "employeeId name department designation profilePhoto role")
        .populate("receivedBy", "employeeId name department designation profilePhoto role")
        .sort({ assignedDate: -1 })
        .lean();

export const findRecentAssignments = (limit = 10) =>
    AssetAssignment.find({ assignmentStatus: "Assigned" })
        .populate("assetId", "assetCode assetName category")
        .populate("employeeId", "employeeId name")
        .sort({ assignedDate: -1 })
        .limit(limit)
        .lean();
