import User from "../../models/Users.js";
import * as userRepo from "../../repositories/user.repository.js";
import { isHrTargetingAdmin } from "../../policies/auth.policy.js";
import { buildPaginationMeta } from "../../utils/pagination.js";
import { buildSearchRegex } from "../../utils/request.js";
import { AppError } from "../../utils/AppError.js";

const VERIFICATION_LABELS = Object.freeze({
    pan: "PAN",
    aadhaar: "Aadhaar",
    bank: "Bank",
});

const collectTypesByStatus = (pendingVerification, status, { uppercase = true } = {}) => {
    const out = [];
    for (const key of ["pan", "aadhaar", "bank"]) {
        if (pendingVerification?.[key]?.status === status) {
            out.push(uppercase ? VERIFICATION_LABELS[key] : key);
        }
    }
    return out;
};

const buildApprovalSetData = (field, pending, reviewerId) => {
    const now = new Date();
    const setData = {};

    if (field === "pan") {
        setData.pan = pending.number;
        setData.panFile = pending.file;
        setData.isPanVerified = true;
        setData.panVerifiedBy = reviewerId;
        setData.panVerifiedAt = now;
    } else if (field === "aadhaar") {
        setData.aadhaar = pending.number;
        setData.aadhaarFile = pending.file;
        setData.isAadhaarVerified = true;
        setData.aadhaarVerifiedBy = reviewerId;
        setData.aadhaarVerifiedAt = now;
    } else {
        setData.bankDetails = {
            accountNumber: pending.accountNumber,
            ifsc: pending.ifsc,
            bankName: pending.bankName,
            cancelledChequeFile: pending.cancelledChequeFile,
            passbookFile: pending.passbookFile,
        };
        setData.isBankVerified = true;
        setData.bankVerifiedBy = reviewerId;
        setData.bankVerifiedAt = now;
    }

    setData[`pendingVerification.${field}.status`] = "approved";
    setData[`pendingVerification.${field}.reviewedAt`] = now;
    setData[`pendingVerification.${field}.reviewedBy`] = reviewerId;
    setData[`pendingVerification.${field}.rejectionReason`] = null;

    return setData;
};

const findDuplicateIdentity = async (field, pending, excludeUserId) => {
    if (field === "pan") {
        return userRepo.findOne({ pan: pending.number, _id: { $ne: excludeUserId } }, { select: "_id" });
    }
    if (field === "aadhaar") {
        return userRepo.findOne(
            { aadhaar: pending.number, _id: { $ne: excludeUserId } },
            { select: "_id" }
        );
    }
    return null;
};

export const getPendingVerificationRequests = async (actor, queryParams = {}) => {
    const {
        page = 1,
        limit = 10,
        search = "",
        department = "",
        designation = "",
        isActive = "",
    } = queryParams;

    const query = {
        _id: { $ne: actor._id },
        isActive: true,
        role: { $ne: "admin" },
        $or: [
            { "pendingVerification.pan.status": "pending" },
            { "pendingVerification.aadhaar.status": "pending" },
            { "pendingVerification.bank.status": "pending" },
        ],
    };

    if (search) {
        const regex = buildSearchRegex(search);
        query.$and = [
            {
                $or: [
                    { employeeId: regex },
                    { name: regex },
                    { email: regex },
                    { mobile: regex },
                    { alternateMobile: regex },
                    { designation: regex },
                ],
            },
        ];
    }

    if (department) query.department = department;
    if (designation) query.designation = designation;
    if (isActive !== "") query.isActive = isActive === "true";

    const pageNum = Number(page);
    const limitNum = Number(limit);
    const skip = (pageNum - 1) * limitNum;

    const baseScope = { _id: { $ne: actor._id }, role: { $ne: "admin" }, isActive: true };

    const [
        users,
        total,
        totalEmployees,
        submittedCount,
        notSubmittedUsers,
        pendingUsers,
        approvedUsers,
    ] = await Promise.all([
        User.find(query)
            .populate("createdBy", "name role")
            .select("employeeId name email mobile department designation role isActive createdBy pendingVerification")
            .sort({ updatedAt: -1 })
            .skip(skip)
            .limit(limitNum)
            .lean(),
        userRepo.countDocuments(query),
        userRepo.countDocuments(baseScope),
        userRepo.countDocuments({
            ...baseScope,
            $or: [
                { "pendingVerification.pan.number": { $exists: true, $ne: null } },
                { "pendingVerification.aadhaar.number": { $exists: true, $ne: null } },
                { "pendingVerification.bank.accountNumber": { $exists: true, $ne: null } },
            ],
        }),
        userRepo.find(
            {
                ...baseScope,
                $and: [
                    { $or: [{ "pendingVerification.pan.number": null }, { "pendingVerification.pan.number": { $exists: false } }] },
                    { $or: [{ "pendingVerification.aadhaar.number": null }, { "pendingVerification.aadhaar.number": { $exists: false } }] },
                    { $or: [{ "pendingVerification.bank.accountNumber": null }, { "pendingVerification.bank.accountNumber": { $exists: false } }] },
                ],
            },
            { select: "name profilePhoto role designation department mobile alternateMobile email", lean: true }
        ),
        userRepo.find(
            {
                ...baseScope,
                $or: [
                    { "pendingVerification.pan.status": "pending" },
                    { "pendingVerification.aadhaar.status": "pending" },
                    { "pendingVerification.bank.status": "pending" },
                ],
            },
            { select: "name profilePhoto role designation department pendingVerification", lean: true }
        ),
        userRepo.find(
            {
                ...baseScope,
                $or: [
                    { "pendingVerification.pan.status": "approved" },
                    { "pendingVerification.aadhaar.status": "approved" },
                    { "pendingVerification.bank.status": "approved" },
                ],
            },
            { select: "name profilePhoto role designation department pendingVerification", lean: true }
        ),
    ]);

    const formattedApprovedUsers = approvedUsers.map((user) => {
        const approvedTypes = collectTypesByStatus(user.pendingVerification, "approved");
        return {
            _id: user._id,
            name: user.name,
            profilePhoto: user.profilePhoto,
            role: user.role,
            designation: user.designation,
            department: user.department,
            approvedTypes,
            approvedCount: approvedTypes.length,
        };
    });

    const data = users.map((user) => ({
        _id: user._id.toString(),
        employeeId: user.employeeId,
        name: user.name,
        email: user.email,
        mobile: user.mobile,
        department: user.department,
        designation: user.designation,
        role: user.role,
        isActive: user.isActive,
        createdBy: user.createdBy,
        pendingTypes: collectTypesByStatus(user.pendingVerification, "pending", { uppercase: false }),
        pendingVerification: user.pendingVerification,
    }));

    return {
        summary: {
            totalEmployees,
            submittedCount,
            pendingCount: pendingUsers.length,
            approvedCount: formattedApprovedUsers.length,
            notSubmittedCount: totalEmployees - submittedCount,
            approvedUsers: formattedApprovedUsers,
            notSubmittedUsers,
        },
        users: data,
        pagination: buildPaginationMeta(total, pageNum, limitNum),
    };
};

export const reviewPendingVerification = async (actor, id, { field, action, reason }) => {
    if (String(actor._id) === String(id)) {
        throw new AppError("You cannot review your own submission", 403);
    }

    if (!["pan", "aadhaar", "bank"].includes(field)) {
        throw new AppError("Invalid field", 400);
    }
    if (!["approve", "reject"].includes(action)) {
        throw new AppError("Invalid action", 400);
    }
    if (action === "reject" && !reason?.trim()) {
        throw new AppError("A rejection reason is required", 400);
    }

    const user = await userRepo.findById(id);
    if (!user) throw new AppError("User not found", 404);

    if (isHrTargetingAdmin(actor, user)) {
        throw new AppError("HR is not allowed to review admin accounts", 403);
    }

    const pending = user.pendingVerification?.[field];
    if (!pending || pending.status !== "pending") {
        throw new AppError(`No pending ${field} submission to review`, 400);
    }

    let setData;
    if (action === "approve") {
        const dup = await findDuplicateIdentity(field, pending, id);
        if (dup) {
            throw new AppError(`Approval failed — another user already has this ${field}`, 400);
        }
        setData = buildApprovalSetData(field, pending, actor._id);
    } else {
        setData = {
            [`pendingVerification.${field}.status`]: "rejected",
            [`pendingVerification.${field}.reviewedAt`]: new Date(),
            [`pendingVerification.${field}.reviewedBy`]: actor._id,
            [`pendingVerification.${field}.rejectionReason`]: reason.trim(),
        };
    }

    const updatedUser = await userRepo
        .findByIdAndUpdate(id, { $set: setData }, { new: true, runValidators: true })
        .select("-passwordHash");

    return {
        message: `${field} submission ${action === "approve" ? "approved" : "rejected"}`,
        user: updatedUser,
    };
};

export const reviewAllPendingVerification = async (actor, id) => {
    if (String(actor._id) === String(id)) {
        throw new AppError("You cannot review your own submission", 403);
    }

    const user = await userRepo.findById(id);
    if (!user) throw new AppError("User not found", 404);

    if (isHrTargetingAdmin(actor, user)) {
        throw new AppError("HR is not allowed to review admin accounts", 403);
    }

    const pv = user.pendingVerification || {};
    const pendingFields = ["pan", "aadhaar", "bank"].filter((f) => pv[f]?.status === "pending");

    if (pendingFields.length === 0) {
        throw new AppError("No pending submissions to review", 400);
    }

    const setData = {};
    const results = {};

    for (const field of pendingFields) {
        const pending = pv[field];
        const dup = await findDuplicateIdentity(field, pending, id);
        if (dup) {
            results[field] = {
                status: "skipped",
                message: `Approval failed — another user already has this ${field}`,
            };
            continue;
        }
        Object.assign(setData, buildApprovalSetData(field, pending, actor._id));
        results[field] = { status: "approved" };
    }

    const approvedCount = Object.values(results).filter((r) => r.status === "approved").length;
    if (approvedCount === 0) {
        throw new AppError(
            "All pending submissions failed — duplicate values found for every field",
            400,
            { results }
        );
    }

    const updatedUser = await userRepo
        .findByIdAndUpdate(id, { $set: setData }, { new: true, runValidators: true })
        .select("-passwordHash");

    const skippedCount = pendingFields.length - approvedCount;

    return {
        message:
            skippedCount > 0
                ? `${approvedCount} field(s) approved, ${skippedCount} skipped due to duplicates`
                : "All pending fields approved",
        results,
        user: updatedUser,
    };
};
