import jwt from "jsonwebtoken";
import bcrypt from "bcryptjs";
import User from "../models/Users.js";
import LeaveBalance from "../models/LeaveBalance.js";
import * as userRepo from "../repositories/user.repository.js";
import { isAdmin, isAdminOrHr } from "../constants/roles.js";
import {
    canUpdateUserProfile,
    canViewFullPhoneBookFields,
    canViewFullUserFields,
    isHrTargetingAdmin,
    shouldIdentityChangesGoToPending,
} from "../policies/auth.policy.js";
import { buildPaginationMeta } from "../utils/pagination.js";
import { buildSearchRegex, parseJsonOrThrow, uploadSingleFileToS3 } from "../utils/request.js";
import { AppError } from "../utils/AppError.js";

const populateUserVerificationRefs = (query) =>
    query
        .populate("createdBy", "name email employeeId role profilePhoto")
        .populate("panVerifiedBy", "name email employeeId role profilePhoto")
        .populate("aadhaarVerifiedBy", "name email employeeId role profilePhoto")
        .populate("bankVerifiedBy", "name email employeeId role profilePhoto")
        .populate("pendingVerification.pan.reviewedBy", "name email employeeId role profilePhoto")
        .populate("pendingVerification.aadhaar.reviewedBy", "name email employeeId role profilePhoto")
        .populate("pendingVerification.bank.reviewedBy", "name email employeeId role profilePhoto");

const generateNextEmployeeId = async () => {
    const lastEmployee = await userRepo.aggregate([
        {
            $match: {
                employeeId: { $exists: true, $ne: null, $regex: /^IART\d+$/ },
            },
        },
        {
            $addFields: {
                employeeNumber: {
                    $toInt: {
                        $substr: [
                            "$employeeId",
                            4,
                            { $subtract: [{ $strLenCP: "$employeeId" }, 4] },
                        ],
                    },
                },
            },
        },
        { $sort: { employeeNumber: -1 } },
        { $limit: 1 },
    ]);

    const nextEmployeeNumber = lastEmployee.length > 0 ? lastEmployee[0].employeeNumber + 1 : 1;
    return `IART${String(nextEmployeeNumber).padStart(3, "0")}`;
};

export const registerUser = async (actor, body, files = {}) => {
    const {
        name,
        email,
        password,
        role,
        mobile,
        alternateMobile,
        address,
        department,
        designation,
        pan,
        aadhaar,
        bankDetails,
        dateOfBirth,
        joiningDate,
        leaveInfo,
    } = body;

    if (role === "admin") {
        throw new AppError("Admin users cannot be created.", 403);
    }

    const requiredFields = { name, email, password, mobile, alternateMobile, department };
    const missingFields = Object.entries(requiredFields)
        .filter(([, value]) => !value)
        .map(([key]) => key);

    if (missingFields.length > 0) {
        throw new AppError(`Missing required fields: ${missingFields.join(", ")}`, 400);
    }

    const sanitizedPan = pan && pan.trim() !== "" ? pan : undefined;
    const sanitizedAadhaar = aadhaar && aadhaar.trim() !== "" ? aadhaar : undefined;

    const existingUser = await userRepo.findOne({
        $or: [
            { email },
            { mobile },
            { alternateMobile },
            sanitizedPan ? { pan: sanitizedPan } : null,
            sanitizedAadhaar ? { aadhaar: sanitizedAadhaar } : null,
        ].filter(Boolean),
    });

    if (existingUser) {
        let field = "email";
        if (existingUser.mobile === mobile) field = "mobile";
        else if (existingUser.alternateMobile === alternateMobile) field = "alternateMobile";
        else if (sanitizedPan && existingUser.pan === sanitizedPan) field = "pan";
        else if (sanitizedAadhaar && existingUser.aadhaar === sanitizedAadhaar) field = "aadhaar";

        throw new AppError(`User with this ${field} already exists`, 400);
    }

    let parsedLeaveInfo = {};
    if (leaveInfo) {
        parsedLeaveInfo = parseJsonOrThrow(leaveInfo, "Invalid leaveInfo format");
    }

    const hashedPassword = await bcrypt.hash(password, 10);

    const [profilePhoto, panFile, aadhaarFile, cancelledChequeFile, passbookFile] =
        await Promise.all([
            uploadSingleFileToS3(files.profilePhoto?.[0]),
            uploadSingleFileToS3(files.panFile?.[0]),
            uploadSingleFileToS3(files.aadhaarFile?.[0]),
            uploadSingleFileToS3(files.cancelledChequeFile?.[0]),
            uploadSingleFileToS3(files.passbookFile?.[0]),
        ]);

    let parsedBankDetails = {};
    if (bankDetails) {
        parsedBankDetails =
            typeof bankDetails === "string" ? JSON.parse(bankDetails) : bankDetails;
    }

    parsedBankDetails = {
        ...parsedBankDetails,
        cancelledChequeFile,
        passbookFile,
    };

    if (parsedBankDetails.accountNumber === "") parsedBankDetails.accountNumber = undefined;
    if (parsedBankDetails.ifsc === "") parsedBankDetails.ifsc = undefined;

    const employeeId = await generateNextEmployeeId();

    const isPanVerified = Boolean(sanitizedPan && panFile);
    const isAadhaarVerified = Boolean(sanitizedAadhaar && aadhaarFile);
    const isBankVerified = Boolean(
        parsedBankDetails.accountNumber &&
        parsedBankDetails.ifsc &&
        parsedBankDetails.bankName &&
        (parsedBankDetails.cancelledChequeFile || parsedBankDetails.passbookFile)
    );

    const user = await userRepo.create({
        createdBy: actor._id || actor.id,
        createdByRole: actor.role,
        employeeId,
        name,
        profilePhoto,
        email,
        mobile,
        alternateMobile,
        address,
        department,
        designation,
        passwordHash: hashedPassword,
        role: role || "employee",
        pan: sanitizedPan,
        aadhaar: sanitizedAadhaar,
        panFile,
        aadhaarFile,
        bankDetails: Object.keys(parsedBankDetails).length > 0 ? parsedBankDetails : undefined,
        dateOfBirth: dateOfBirth || null,
        joiningDate,
        leaveInfo: {
            balance: typeof parsedLeaveInfo.balance === "number" ? parsedLeaveInfo.balance : 0,
            extraLOP: typeof parsedLeaveInfo.extraLOP === "number" ? parsedLeaveInfo.extraLOP : 0,
            updatedOn: new Date(),
        },
        isActive: true,
        isPanVerified,
        panVerifiedBy: isPanVerified ? actor._id : null,
        panVerifiedAt: isPanVerified ? new Date() : null,
        isAadhaarVerified,
        aadhaarVerifiedBy: isAadhaarVerified ? actor._id : null,
        aadhaarVerifiedAt: isAadhaarVerified ? new Date() : null,
        isBankVerified,
        bankVerifiedBy: isBankVerified ? actor._id : null,
        bankVerifiedAt: isBankVerified ? new Date() : null,
    });

    const currentYear = new Date().getFullYear();
    await LeaveBalance.create({
        userId: user._id,
        year: currentYear,
        personal_total_leaves: 12,
        personal_leaves_taken: 0,
        personal_remaining_leaves: 12,
        sick_total_leaves: 12,
        sick_leaves_taken: 0,
        sick_remaining_leaves: 12,
    });

    const { passwordHash: _passwordHash, ...userData } = user.toObject();
    return userData;
};

export const loginUser = async ({ email, password }) => {
    if (!email || !password) {
        const missing = [];
        if (!email) missing.push("email");
        if (!password) missing.push("password");
        throw new AppError(`Missing required fields: ${missing.join(", ")}`, 400);
    }

    const user = await User.findOne({ email, isActive: true }).select("+passwordHash");
    if (!user || !(await user.matchPassword(password))) {
        throw new AppError("Invalid email or password", 401);
    }

    const token = jwt.sign({ id: user._id }, process.env.SECRET_KEY, { expiresIn: "7d" });
    const { passwordHash: _passwordHash, ...userData } = user.toObject();

    return {
        token,
        user: {
            ...userData,
            leaveInfo: user.leaveInfo,
        },
    };
};

export const getAllUsers = async (actor, queryParams = {}) => {
    const {
        page = 1,
        limit = 10,
        search = "",
        role = "",
        department = "",
        designation = "",
        isActive = "",
        selfInclude = "false",
    } = queryParams;

    const query = {};
    if (selfInclude !== "true") {
        query._id = { $ne: actor._id };
    }

    if (search) {
        const regex = buildSearchRegex(search);
        query.$or = [
            { employeeId: regex },
            { name: regex },
            { email: regex },
            { mobile: regex },
            { alternateMobile: regex },
            { address: regex },
            { designation: regex },
        ];
    }

    if (role) query.role = role;
    if (department) query.department = department;
    if (designation) query.designation = designation;
    if (isActive !== "") query.isActive = isActive === "true";

    const pageNum = Number(page);
    const limitNum = Number(limit);
    const skip = (pageNum - 1) * limitNum;

    const selectFields = canViewFullUserFields(actor)
        ? "-passwordHash"
        : "-passwordHash -address -alternateMobile -pan -aadhaar -bankDetails";

    const [users, total] = await Promise.all([
        populateUserVerificationRefs(User.find(query))
            .select(selectFields)
            .sort({ createdAt: -1 })
            .skip(skip)
            .limit(limitNum)
            .lean(),
        userRepo.countDocuments(query),
    ]);

    return {
        users: users.map((u) => ({ ...u, _id: u._id.toString() })),
        pagination: buildPaginationMeta(total, pageNum, limitNum),
    };
};

export const getAllUsersPhoneBook = async (actor, queryParams = {}) => {
    const {
        page = 1,
        limit = 10,
        search = "",
        role = "",
        department = "",
        designation = "",
    } = queryParams;

    const query = { _id: { $ne: actor._id }, isActive: true };

    if (String(search).trim()) {
        const regex = buildSearchRegex(String(search).trim());
        query.$or = [
            { name: regex },
            { email: regex },
            { mobile: regex },
            { alternateMobile: regex },
            { address: regex },
            { designation: regex },
        ];
    }

    if (role) query.role = role;
    if (department) query.department = department;
    if (designation) query.designation = designation;

    const pageNumber = Math.max(1, Number(page) || 1);
    const pageLimit = Math.min(100, Math.max(1, Number(limit) || 10));
    const skip = (pageNumber - 1) * pageLimit;

    const selectFields = canViewFullPhoneBookFields(actor)
        ? "-passwordHash"
        : [
            "_id",
            "employeeId",
            "role",
            "profilePhoto",
            "name",
            "isActive",
            "designation",
            "dateOfBirth",
            "mobile",
            "email",
            "department",
            "joiningDate",
            "github",
        ].join(" ");

    const [users, total] = await Promise.all([
        userRepo.find(query, {
            select: selectFields,
            sort: { createdAt: -1 },
            skip,
            limit: pageLimit,
            lean: true,
        }),
        userRepo.countDocuments(query),
    ]);

    return {
        users,
        pagination: buildPaginationMeta(total, pageNumber, pageLimit),
    };
};

export const getProfile = async (userId) => {
    const profile = await populateUserVerificationRefs(
        User.findById(userId).select("-passwordHash")
    );
    if (!profile) throw new AppError("User not found", 404);
    return profile;
};

export const deleteUser = async (id) => {
    const user = await userRepo.findByIdAndDelete(id);
    if (!user) throw new AppError("User not found", 404);
};

export const updateUser = async (actor, id, body, files = {}) => {
    const { oldPassword, newPassword, bankDetails, leaveInfo, isActive, ...rest } = body;

    const actorIsAdmin = isAdmin(actor);
    const actorIsAdminOrHr = isAdminOrHr(actor);

    const user = await userRepo.findById(id);
    if (!user) throw new AppError("User not found", 404);

    if (!canUpdateUserProfile(actor, id)) {
        throw new AppError("You are not authorized to update this profile", 403);
    }

    if (isHrTargetingAdmin(actor, user)) {
        throw new AppError("HR is not allowed to update admin accounts", 403);
    }

    const goesToPending = shouldIdentityChangesGoToPending(actor, id);
    const updateData = { ...rest };
    const setData = {};
    const unsetData = {};

    if (isActive !== undefined) updateData.isActive = isActive;
    if (!actorIsAdmin) delete updateData.role;
    if (!actorIsAdminOrHr) {
        delete updateData.department;
        delete updateData.designation;
    }

    const incomingPan = updateData.pan;
    const incomingAadhaar = updateData.aadhaar;

    const isClearingPan = "pan" in body && String(body.pan || "").trim() === "";
    const isClearingAadhaar = "aadhaar" in body && String(body.aadhaar || "").trim() === "";

    delete updateData.pan;
    delete updateData.aadhaar;

    if (!isClearingAadhaar && incomingAadhaar !== undefined && incomingAadhaar !== null) {
        if (!/^[0-9]{12}$/.test(incomingAadhaar)) {
            throw new AppError("Aadhaar number must be a 12-digit numeric value", 400);
        }
    }

    if (!isClearingPan && incomingPan !== undefined && incomingPan !== null) {
        if (!/^[A-Z]{5}[0-9]{4}[A-Z]{1}$/.test(incomingPan)) {
            throw new AppError("Invalid PAN format", 400);
        }
    }

    let parsedBank = null;
    if (bankDetails) {
        const parsed = parseJsonOrThrow(bankDetails, "Invalid bankDetails format");
        if (parsed && typeof parsed === "object" && Object.keys(parsed).length > 0) {
            parsedBank = { ...parsed };
            Object.keys(parsedBank).forEach((key) => {
                if (parsedBank[key] === "") parsedBank[key] = null;
            });
            if (parsedBank.accountNumber && !/^[0-9]{9,18}$/.test(parsedBank.accountNumber)) {
                throw new AppError("Account number must be 9-18 digits", 400);
            }
            if (parsedBank.ifsc && !/^[A-Z]{4}0[A-Z0-9]{6}$/.test(parsedBank.ifsc)) {
                throw new AppError("Invalid IFSC code format", 400);
            }
        }
    }

    if (newPassword) {
        if (newPassword.length < 6) {
            throw new AppError("New password must be at least 6 characters long", 400);
        }
        if (actorIsAdminOrHr) {
            updateData.passwordHash = await bcrypt.hash(newPassword, 10);
        } else {
            if (!oldPassword) {
                throw new AppError("Old password is required to change password", 400);
            }
            const isMatch = await bcrypt.compare(oldPassword, user.passwordHash);
            if (!isMatch) throw new AppError("Old password is incorrect", 400);
            if (oldPassword === newPassword) {
                throw new AppError("New password cannot be same as old password", 400);
            }
            updateData.passwordHash = await bcrypt.hash(newPassword, 10);
        }
    }

    let parsedLeaveInfo = null;
    if (leaveInfo) {
        parsedLeaveInfo = parseJsonOrThrow(leaveInfo, "Invalid leaveInfo format");
    }

    if (parsedLeaveInfo && typeof parsedLeaveInfo.balance === "number") {
        if (!actorIsAdminOrHr) {
            throw new AppError("Only Admins and HR can update leave balance manually", 403);
        }
        updateData.leaveInfo = {
            balance: parsedLeaveInfo.balance,
            updatedOn: new Date(),
        };
    }

    if (updateData.dateOfBirth) {
        const dob = new Date(updateData.dateOfBirth);
        if (Number.isNaN(dob.getTime())) {
            throw new AppError("Invalid date of birth", 400);
        }
        updateData.dateOfBirth = dob;
    }

    const [profilePhotoUrl, panFileUrl, aadhaarFileUrl, chequeFileUrl, passbookFileUrl] =
        await Promise.all([
            uploadSingleFileToS3(files.profilePhoto?.[0]),
            uploadSingleFileToS3(files.panFile?.[0]),
            uploadSingleFileToS3(files.aadhaarFile?.[0]),
            uploadSingleFileToS3(files.cancelledChequeFile?.[0]),
            uploadSingleFileToS3(files.passbookFile?.[0]),
        ]);

    if (profilePhotoUrl) updateData.profilePhoto = profilePhotoUrl;

    const panTouched = isClearingPan || "pan" in body || Boolean(panFileUrl);
    const aadhaarTouched = isClearingAadhaar || "aadhaar" in body || Boolean(aadhaarFileUrl);
    const bankTouched =
        Boolean(parsedBank && Object.keys(parsedBank).length > 0) ||
        Boolean(chequeFileUrl) ||
        Boolean(passbookFileUrl);

    if (isClearingPan) {
        unsetData.pan = "";
        unsetData.panFile = "";
        updateData.isPanVerified = false;
        updateData.panVerifiedBy = null;
        updateData.panVerifiedAt = null;
        unsetData["pendingVerification.pan"] = "";
    }
    if (isClearingAadhaar) {
        unsetData.aadhaar = "";
        unsetData.aadhaarFile = "";
        updateData.isAadhaarVerified = false;
        updateData.aadhaarVerifiedBy = null;
        updateData.aadhaarVerifiedAt = null;
        unsetData["pendingVerification.aadhaar"] = "";
    }

    if (goesToPending) {
        if (panTouched && !isClearingPan) {
            setData["pendingVerification.pan"] = {
                number: incomingPan ?? user.pan,
                file: panFileUrl || user.panFile,
                status: "pending",
                submittedAt: new Date(),
                reviewedAt: null,
                reviewedBy: null,
                rejectionReason: null,
            };
        }
        if (aadhaarTouched && !isClearingAadhaar) {
            setData["pendingVerification.aadhaar"] = {
                number: incomingAadhaar ?? user.aadhaar,
                file: aadhaarFileUrl || user.aadhaarFile,
                status: "pending",
                submittedAt: new Date(),
                reviewedAt: null,
                reviewedBy: null,
                rejectionReason: null,
            };
        }
        if (bankTouched) {
            const existingBank = user.bankDetails?.toObject?.() || {};
            setData["pendingVerification.bank"] = {
                accountNumber: parsedBank?.accountNumber ?? existingBank.accountNumber,
                ifsc: parsedBank?.ifsc ?? existingBank.ifsc,
                bankName: parsedBank?.bankName ?? existingBank.bankName,
                cancelledChequeFile: chequeFileUrl || existingBank.cancelledChequeFile || null,
                passbookFile: passbookFileUrl || existingBank.passbookFile || null,
                status: "pending",
                submittedAt: new Date(),
                reviewedAt: null,
                reviewedBy: null,
                rejectionReason: null,
            };
        }
    } else {
        if (panTouched && !isClearingPan) {
            updateData.pan = incomingPan ?? user.pan;
            if (panFileUrl) updateData.panFile = panFileUrl;
            const finalPanFile = panFileUrl || user.panFile;
            updateData.isPanVerified = Boolean(updateData.pan && finalPanFile);
            updateData.panVerifiedBy = updateData.isPanVerified ? actor._id : null;
            updateData.panVerifiedAt = updateData.isPanVerified ? new Date() : null;
            unsetData["pendingVerification.pan"] = "";
        }
        if (aadhaarTouched && !isClearingAadhaar) {
            updateData.aadhaar = incomingAadhaar ?? user.aadhaar;
            if (aadhaarFileUrl) updateData.aadhaarFile = aadhaarFileUrl;
            const finalAadhaarFile = aadhaarFileUrl || user.aadhaarFile;
            updateData.isAadhaarVerified = Boolean(updateData.aadhaar && finalAadhaarFile);
            updateData.aadhaarVerifiedBy = updateData.isAadhaarVerified ? actor._id : null;
            updateData.aadhaarVerifiedAt = updateData.isAadhaarVerified ? new Date() : null;
            unsetData["pendingVerification.aadhaar"] = "";
        }
        if (bankTouched) {
            const mergedBank = {
                ...(user.bankDetails?.toObject?.() || {}),
                ...(parsedBank || {}),
            };
            if (chequeFileUrl) mergedBank.cancelledChequeFile = chequeFileUrl;
            if (passbookFileUrl) mergedBank.passbookFile = passbookFileUrl;
            updateData.bankDetails = mergedBank;
            const bankComplete = Boolean(
                mergedBank.accountNumber &&
                mergedBank.ifsc &&
                mergedBank.bankName &&
                (mergedBank.cancelledChequeFile || mergedBank.passbookFile)
            );
            updateData.isBankVerified = bankComplete;
            updateData.bankVerifiedBy = bankComplete ? actor._id : null;
            updateData.bankVerifiedAt = bankComplete ? new Date() : null;
            unsetData["pendingVerification.bank"] = "";
        }
    }

    const mongoUpdate = {};
    if (Object.keys(updateData).length) mongoUpdate.$set = { ...updateData, ...setData };
    else if (Object.keys(setData).length) mongoUpdate.$set = setData;
    if (Object.keys(unsetData).length) mongoUpdate.$unset = unsetData;

    if (!mongoUpdate.$set && !mongoUpdate.$unset) {
        throw new AppError("No changes provided", 400);
    }

    return userRepo
        .findByIdAndUpdate(id, mongoUpdate, { new: true, runValidators: true })
        .select("-passwordHash");
};

export const toggleUserStatus = async (actor, userId, isActive) => {
    if (String(actor._id) === String(userId)) {
        throw new AppError("You cannot deactivate your own account", 400);
    }

    const user = await userRepo
        .findByIdAndUpdate(userId, { isActive }, { new: true })
        .select("-passwordHash");

    if (!user) throw new AppError("User not found", 404);
    return user;
};

export const changeUserPassword = async (actor, userId, newPassword) => {
    const targetUser = await userRepo.findById(userId, { select: "_id role" });
    if (!targetUser) {
        throw new AppError("User not found", 404);
    }

    if (isHrTargetingAdmin(actor, targetUser)) {
        throw new AppError("HR is not allowed to change admin account password", 403);
    }

    const passwordHash = await bcrypt.hash(newPassword, 10);

    await userRepo
        .findByIdAndUpdate(userId, { $set: { passwordHash } }, { new: true })
        .select("-passwordHash");
};
