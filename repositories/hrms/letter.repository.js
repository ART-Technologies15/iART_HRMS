import Letter from "../../models/hrms/Letter.js";

/**
 * Pure data-access methods for the Letter collection.
 */

export const revokeActiveByEmployeeAndType = (employeeId, type, updatedBy) =>
    Letter.updateMany(
        { employee: employeeId, type, status: "active" },
        { $set: { status: "revoked", updatedBy } }
    );

export const create = (data) => Letter.create(data);

export const findById = (id) => Letter.findById(id);

export const findActiveByEmployee = (employeeId) =>
    Letter.find({ employee: employeeId, status: "active" })
        .populate("assignedBy", "name employeeId")
        .populate("updatedBy", "name employeeId")
        .sort({ assignedAt: -1 })
        .lean();

export const findAllByEmployee = (employeeId) =>
    Letter.find({ employee: employeeId })
        .populate("assignedBy", "name employeeId role")
        .populate("updatedBy", "name employeeId role")
        .sort({ createdAt: -1 })
        .lean();

export const findByIdAndUpdatePopulated = (id, update) =>
    Letter.findByIdAndUpdate(id, update, { new: true, runValidators: true })
        .populate("employee", "name employeeId email department designation")
        .populate("assignedBy", "name employeeId role")
        .populate("updatedBy", "name employeeId role");
