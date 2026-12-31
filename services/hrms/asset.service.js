import mongoose from "mongoose";
import * as assetRepo from "../../repositories/hrms/asset.repository.js";
import { buildPaginationMeta, parsePageParams } from "../../utils/pagination.js";
import { buildSearchRegex } from "../../utils/request.js";
import { AppError } from "../../utils/AppError.js";

export const createAsset = async (body) => {
    const {
        assetCode,
        assetName,
        category,
        brand,
        model,
        serialNumber,
        purchaseDate,
        purchasePrice,
        warrantyExpiry,
        vendor,
        condition,
        notes,
        status,
    } = body;

    const exists = await assetRepo.findInventoryOne(
        {
            $or: [
                { assetCode: assetCode.trim() },
                ...(serialNumber ? [{ serialNumber: serialNumber.trim() }] : []),
            ],
        },
        { lean: true }
    );

    if (exists) {
        throw new AppError(
            exists.assetCode === assetCode
                ? "Asset code already exists."
                : "Serial number already exists.",
            400
        );
    }

    return assetRepo.createInventory({
        assetCode: assetCode.trim().toUpperCase(),
        assetName: assetName.trim(),
        category,
        brand,
        model,
        serialNumber,
        purchaseDate,
        purchasePrice,
        warrantyExpiry,
        vendor,
        condition,
        notes,
        status,
    });
};

export const getAllAssets = async (queryParams = {}) => {
    const {
        page = 1,
        limit = 10,
        search = "",
        category = "",
        status = "",
        condition = "",
        brand = "",
        assigned = "",
        isActive = "",
    } = queryParams;

    const query = {};

    if (search) {
        const regex = buildSearchRegex(search);
        query.$or = [
            { assetCode: regex },
            { assetName: regex },
            { category: regex },
            { brand: regex },
            { model: regex },
            { serialNumber: regex },
            { vendor: regex },
        ];
    }

    if (category) query.category = category;
    if (status) query.status = status;
    if (condition) query.condition = condition;
    if (brand) query.brand = brand;

    if (isActive !== "") {
        query.isActive = isActive === "true";
    }
    if (assigned === "true") {
        query.currentAssignedTo = { $ne: null };
    }
    if (assigned === "false") {
        query.currentAssignedTo = null;
    }

    const { page: pageNum, limit: limitNum, skip } = parsePageParams(queryParams);

    const [assets, total] = await Promise.all([
        assetRepo.findInventoryPaginated(query, { skip, limit: limitNum }),
        assetRepo.countInventory(query),
    ]);

    return {
        assets,
        pagination: buildPaginationMeta(total, pageNum, limitNum),
    };
};

export const getAssetById = async (id) => {
    const asset = await assetRepo.findInventoryById(id, {
        populate: {
            path: "currentAssignedTo",
            select: "employeeId name designation department email mobile profilePhoto",
        },
        lean: true,
    });

    if (!asset) throw new AppError("Asset not found.", 404);
    return asset;
};

export const updateAsset = async (id, body) => {
    const asset = await assetRepo.findInventoryById(id);
    if (!asset) throw new AppError("Asset not found.", 404);

    const {
        assetCode,
        assetName,
        category,
        brand,
        model,
        serialNumber,
        purchaseDate,
        purchasePrice,
        warrantyExpiry,
        vendor,
        condition,
        status,
        notes,
    } = body;

    if (assetCode && assetCode !== asset.assetCode) {
        const exists = await assetRepo.findInventoryOne(
            { assetCode, _id: { $ne: id } },
            { lean: true }
        );
        if (exists) throw new AppError("Asset Code already exists.", 400);
        asset.assetCode = assetCode.toUpperCase();
    }

    if (serialNumber && serialNumber !== asset.serialNumber) {
        const exists = await assetRepo.findInventoryOne(
            { serialNumber, _id: { $ne: id } },
            { lean: true }
        );
        if (exists) throw new AppError("Serial Number already exists.", 400);
        asset.serialNumber = serialNumber;
    }

    const updatable = {
        assetName,
        category,
        brand,
        model,
        purchaseDate,
        purchasePrice,
        warrantyExpiry,
        vendor,
        condition,
        status,
        notes,
    };

    for (const [key, val] of Object.entries(updatable)) {
        if (val !== undefined) asset[key] = val;
    }

    await asset.save();
    return asset;
};

export const deleteAsset = async (id) => {
    const asset = await assetRepo.findInventoryById(id);
    if (!asset) throw new AppError("Asset not found.", 404);

    if (asset.status === "Assigned") {
        throw new AppError("Assigned asset cannot be deleted.", 400);
    }

    await assetRepo.deleteAssignmentsByAssetId(asset._id);
    await assetRepo.deleteInventoryById(asset._id);
};

export const toggleAssetStatus = async (id) => {
    const asset = await assetRepo.findInventoryById(id);
    if (!asset) throw new AppError("Asset not found.", 404);

    if (asset.isActive && asset.status === "Assigned") {
        throw new AppError("Assigned asset cannot be deactivated.", 400);
    }

    asset.isActive = !asset.isActive;
    await asset.save();
    return asset;
};

export const assignAsset = async (id, actorUserId, { employeeId, expectedReturnDate, remarks }) => {
    const asset = await assetRepo.findInventoryById(id);
    if (!asset) throw new AppError("Asset not found", 404);
    if (!asset.isActive) throw new AppError("Asset is inactive", 400);
    if (asset.status !== "Available") {
        throw new AppError(`Asset is currently ${asset.status}`, 400);
    }

    const assignment = await assetRepo.createAssignment({
        assetId: id,
        employeeId,
        assignedBy: actorUserId,
        expectedReturnDate,
        remarks,
        assignmentStatus: "Assigned",
        conditionAtAssignment: asset.condition,
    });

    asset.status = "Assigned";
    asset.currentAssignedTo = employeeId;
    await asset.save();

    return assignment;
};

export const returnAsset = async (
    id,
    actorUserId,
    { returnedDate, conditionAtReturn, returnRemarks }
) => {
    const asset = await assetRepo.findInventoryById(id);
    if (!asset) throw new AppError("Asset not found", 404);

    const assignment = await assetRepo.findActiveAssignment(id);
    if (!assignment) throw new AppError("No active assignment found", 404);

    assignment.assignmentStatus = "Returned";
    assignment.returnedDate = returnedDate || new Date();
    assignment.receivedBy = actorUserId;
    assignment.returnRemarks = returnRemarks;
    assignment.conditionAtReturn = conditionAtReturn;
    await assignment.save();

    asset.currentAssignedTo = null;
    asset.condition =
        conditionAtReturn === "Lost" ? "Lost" : conditionAtReturn || asset.condition;
    asset.status =
        conditionAtReturn === "Lost"
            ? "Lost"
            : conditionAtReturn === "Damaged"
                ? "Repair"
                : "Available";

    await asset.save();
};

export const transferAsset = async (actorUserId, { assetId, newEmployeeId, remarks }) => {
    const session = await mongoose.startSession();
    try {
        session.startTransaction();

        const asset = await assetRepo.findInventoryById(assetId, { session });
        if (!asset) {
            await session.abortTransaction();
            throw new AppError("Asset not found", 404);
        }

        const currentAssignment = await assetRepo.findActiveAssignment(assetId, { session });
        if (!currentAssignment) {
            await session.abortTransaction();
            throw new AppError("No active assignment found", 404);
        }

        currentAssignment.assignmentStatus = "Transferred";
        currentAssignment.returnedDate = new Date();
        currentAssignment.receivedBy = actorUserId;
        currentAssignment.returnRemarks = remarks;
        await currentAssignment.save({ session });

        const [newAssignment] = await assetRepo.createAssignment(
            {
                assetId,
                employeeId: newEmployeeId,
                assignedBy: actorUserId,
                assignedDate: new Date(),
                assignmentStatus: "Assigned",
                remarks,
                conditionAtAssignment: asset.condition,
            },
            { session }
        );

        asset.currentAssignedTo = newEmployeeId;
        await asset.save({ session });

        await session.commitTransaction();
        return newAssignment;
    } catch (err) {
        if (session.inTransaction()) {
            await session.abortTransaction();
        }
        throw err;
    } finally {
        session.endSession();
    }
};

export const getAssignedAssets = async (queryParams = {}) => {
    const {
        page = 1,
        limit = 10,
        search = "",
        department = "",
        designation = "",
        category = "",
    } = queryParams;

    const pageNum = Number(page);
    const limitNum = Number(limit);
    const skip = (pageNum - 1) * limitNum;

    const assignmentQuery = { assignmentStatus: "Assigned" };
    const assetMatch = {};
    const employeeMatch = {};

    if (category) assetMatch.category = category;
    if (department) employeeMatch.department = department;
    if (designation) employeeMatch.designation = designation;

    if (search) {
        const regex = buildSearchRegex(search);
        assignmentQuery.$or = [{ remarks: regex }];
        assetMatch.$or = [
            { assetName: regex },
            { assetCode: regex },
            { serialNumber: regex },
            { brand: regex },
            { model: regex },
        ];
        employeeMatch.$or = [{ name: regex }, { employeeId: regex }];
    }

    const [assignments, total] = await Promise.all([
        assetRepo.findAssignedPaginated(assignmentQuery, assetMatch, employeeMatch, {
            skip,
            limit: limitNum,
        }),
        assetRepo.countAssignments({ assignmentStatus: "Assigned" }),
    ]);

    const filtered = assignments.filter((a) => a.assetId && a.employeeId);

    return {
        assignments: filtered,
        pagination: buildPaginationMeta(total, pageNum, limitNum),
    };
};

export const getEmployeeAssets = async (employeeId, queryParams = {}) => {
    const { search = "", status = "", page = 1, limit = 10 } = queryParams;

    const query = { employeeId };
    if (status) query.assignmentStatus = status;

    const assignments = await assetRepo.findEmployeeAssignments(query, search);
    const filtered = assignments.filter((item) => item.assetId);

    const pageNum = Number(page);
    const limitNum = Number(limit);
    const skip = (pageNum - 1) * limitNum;
    const paginated = filtered.slice(skip, skip + limitNum);

    return {
        total: filtered.length,
        assets: paginated,
        pagination: {
            page: pageNum,
            limit: limitNum,
            total: filtered.length,
            totalPages: Math.ceil(filtered.length / limitNum),
        },
    };
};

export const getAssetHistory = async (id) => {
    const asset = await assetRepo.findInventoryById(id, {
        populate: {
            path: "currentAssignedTo",
            select: "employeeId name department designation profilePhoto role",
        },
        lean: true,
    });

    if (!asset) throw new AppError("Asset not found.", 404);

    const history = await assetRepo.findAssetHistory(id);
    return { asset, history };
};

export const getAssetDashboard = async () => {
    const today = new Date();
    const next30Days = new Date();
    next30Days.setDate(next30Days.getDate() + 30);

    const [
        totalAssets,
        assignedAssets,
        availableAssets,
        repairAssets,
        lostAssets,
        scrappedAssets,
        warrantyExpiring,
        recentAssignments,
    ] = await Promise.all([
        assetRepo.countInventory({ isActive: true }),
        assetRepo.countInventory({ status: "Assigned", isActive: true }),
        assetRepo.countInventory({ status: "Available", isActive: true }),
        assetRepo.countInventory({ status: "Repair", isActive: true }),
        assetRepo.countInventory({ status: "Lost", isActive: true }),
        assetRepo.countInventory({ status: "Scrapped", isActive: true }),
        assetRepo.countInventory({
            warrantyExpiry: { $gte: today, $lte: next30Days },
            isActive: true,
        }),
        assetRepo.findRecentAssignments(10),
    ]);

    return {
        totalAssets,
        assignedAssets,
        availableAssets,
        repairAssets,
        lostAssets,
        scrappedAssets,
        warrantyExpiring,
        recentAssignments,
    };
};
