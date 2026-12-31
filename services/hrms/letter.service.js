import * as letterRepo from "../../repositories/hrms/letter.repository.js";
import * as userRepo from "../../repositories/user.repository.js";
import { getLetterTitle } from "../../helpers/hrms/userDocument.helper.js";
import { isValidObjectId, uploadSingleFileToS3 } from "../../utils/request.js";
import { AppError } from "../../utils/AppError.js";

export const uploadUserLetter = async (actor, body, files = {}) => {
    const { userId, type } = body;

    if (!userId || !isValidObjectId(userId)) {
        throw new AppError("Valid userId is required.", 400);
    }
    if (!type?.trim()) {
        throw new AppError("Letter type is required.", 400);
    }

    const letterFile = files.file?.[0];
    if (!letterFile) {
        throw new AppError("Letter file is required.", 400);
    }

    const user = await userRepo.findById(userId);
    if (!user) throw new AppError("User not found.", 404);

    const letterType = type.toLowerCase().trim();
    const fileUrl = await uploadSingleFileToS3(letterFile);
    if (!fileUrl) throw new AppError("S3 URL could not be obtained.", 500);

    await letterRepo.revokeActiveByEmployeeAndType(userId, letterType, actor?._id || null);

    return letterRepo.create({
        employee: userId,
        type: letterType,
        title: getLetterTitle(letterType),
        file: fileUrl,
        status: "active",
        assignedAt: new Date(),
        assignedBy: actor?._id || null,
        updatedBy: actor?._id || null,
    });
};

export const getSelfLetters = async (userId) => {
    if (!userId) throw new AppError("Authentication required.", 401);

    const user = await userRepo.findById(userId, { select: "_id employeeId name email" });
    if (!user) throw new AppError("User not found.", 404);

    const letters = await letterRepo.findActiveByEmployee(userId);

    return {
        userId: user._id,
        employeeId: user.employeeId,
        name: user.name,
        email: user.email,
        totalLetters: letters.length,
        letters,
    };
};

export const getEmployeeLetters = async (actorUserId, employeeId) => {
    if (!actorUserId) throw new AppError("Authentication required.", 401);
    if (!employeeId || !isValidObjectId(employeeId)) {
        throw new AppError("Valid employee ID is required.", 400);
    }

    const user = await userRepo.findById(employeeId, {
        select: "_id employeeId name email department designation role",
    });
    if (!user) throw new AppError("Employee not found.", 404);

    const letters = await letterRepo.findAllByEmployee(employeeId);

    return {
        employee: {
            userId: user._id,
            employeeId: user.employeeId,
            name: user.name,
            email: user.email,
            department: user.department,
            designation: user.designation,
            role: user.role,
        },
        totalLetters: letters.length,
        activeLetters: letters.filter((l) => l.status === "active").length,
        revokedLetters: letters.filter((l) => l.status === "revoked").length,
        letters,
    };
};

export const updateLetterStatus = async (actor, id, { status }) => {
    const allowedStatuses = ["active", "revoked"];
    if (!status || !allowedStatuses.includes(status.toLowerCase())) {
        throw new AppError("Status must be either active or revoked.", 400);
    }

    const letter = await letterRepo.findById(id);
    if (!letter) throw new AppError("Letter not found.", 404);

    const normalized = status.toLowerCase();
    const updatedLetter = await letterRepo.findByIdAndUpdatePopulated(id, {
        $set: {
            status: normalized,
            updatedBy: actor._id,
            updatedAt: new Date(),
        },
    });

    return { normalized, updatedLetter };
};
