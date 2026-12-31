import mongoose from "mongoose";
import moment from "moment-timezone";
import * as attendanceRepo from "../../repositories/hrms/attendance.repository.js";
import * as regularizationRepo from "../../repositories/hrms/regularization.repository.js";
import { isAdmin } from "../../constants/roles.js";
import {
    canUpdateRegularization,
    canViewRegularizationById,
} from "../../policies/hrms/attendance.policy.js";
import { updateMonthlySummary } from "../../utils/updateMonthlySummary.js";
import { buildSearchRegex } from "../../utils/request.js";
import { buildPaginationMeta } from "../../utils/pagination.js";
import { formatDateKeyIST, nowIST, startOfDayIST, toIST } from "../../utils/dateTime.js";
import MailService from "./mailService.js";
import { AppError } from "../../utils/AppError.js";

/**
 * Shared validator for create & update regularization payloads.
 */
const validateRegularizationTiming = (
    { attendanceDate, requestedPunchIn, requestedPunchOut, reason },
    { missingMessage, orderMessage, strictGreater = false }
) => {
    if (!attendanceDate || !requestedPunchIn || !requestedPunchOut || !reason) {
        throw new AppError(missingMessage, 400);
    }

    const attendanceMoment = startOfDayIST(attendanceDate);
    if (attendanceMoment.isAfter(nowIST(), "day")) {
        throw new AppError("Future attendance cannot be regularized.", 400);
    }

    const punchIn = moment(requestedPunchIn);
    const punchOut = moment(requestedPunchOut);

    if (!punchIn.isValid() || !punchOut.isValid()) {
        throw new AppError("Invalid punch timings.", 400);
    }

    if (strictGreater ? !punchOut.isAfter(punchIn) : punchOut.isSameOrBefore(punchIn)) {
        throw new AppError(orderMessage, 400);
    }

    const attendanceDateString = attendanceMoment.format("YYYY-MM-DD");
    if (toIST(punchIn).format("YYYY-MM-DD") !== attendanceDateString) {
        throw new AppError("Punch-in date must match attendance date.", 400);
    }
    if (toIST(punchOut).format("YYYY-MM-DD") !== attendanceDateString) {
        throw new AppError("Punch-out date must match attendance date.", 400);
    }

    return attendanceMoment;
};

const getAttendanceSnapshot = async (userId, attendanceMoment) => {
    let attendanceId = null;
    let attendanceRecordId = null;
    let currentPunchIn = null;
    let currentPunchOut = null;

    const attendance = await attendanceRepo.findOneByUser(userId);
    if (attendance) {
        attendanceId = attendance._id;
        const record = attendance.records.find((r) =>
            toIST(r.date).isSame(attendanceMoment, "day")
        );
        if (record) {
            attendanceRecordId = record._id;
            currentPunchIn = record.punchIn;
            currentPunchOut = record.punchOut;
        }
    }

    return { attendanceId, attendanceRecordId, currentPunchIn, currentPunchOut };
};

export const createRegularization = async (actor, body) => {
    const { requestedPunchIn, requestedPunchOut, requestType, reason, userId } = body;
    const employeeId = isAdmin(actor) ? userId : actor._id;

    if (!employeeId) throw new AppError("User is required.", 400);

    const attendanceMoment = validateRegularizationTiming(body, {
        missingMessage: "All required fields must be provided.",
        orderMessage: "Punch-out must be after punch-in.",
    });

    const pendingRequest = await regularizationRepo.findOne({
        userId: employeeId,
        attendanceDate: attendanceMoment.toDate(),
        status: "Pending",
    });
    if (pendingRequest) {
        throw new AppError("A regularization request is already pending for this date.", 409);
    }

    const snapshot = await getAttendanceSnapshot(employeeId, attendanceMoment);

    const regularization = await regularizationRepo.create({
        ...snapshot,
        userId: employeeId,
        attendanceDate: attendanceMoment.toDate(),
        requestedPunchIn,
        requestedPunchOut,
        requestType,
        reason,
    });

    try {
        MailService.sendRegularizationNotification(regularization).catch((e) =>
            console.error("Mailer error:", e)
        );
        MailService.sendRegularizationSelfNotification(regularization).catch((e) =>
            console.error("Mailer error:", e)
        );
    } catch (e) {
        console.error("Failed to queue mail:", e);
    }

    return regularization;
};

export const updateRegularization = async (actor, regularizationId, body) => {
    const { requestedPunchIn, requestedPunchOut, requestType, reason } = body;

    const regularization = await regularizationRepo.findById(regularizationId);
    if (!regularization) {
        throw new AppError("Regularization request not found.", 404);
    }

    if (!canUpdateRegularization(actor, regularization)) {
        throw new AppError("You are not authorized to update this request.", 403);
    }

    if (regularization.status !== "Pending") {
        throw new AppError(
            `This request has already been ${regularization.status.toLowerCase()}.`,
            400
        );
    }

    const attendanceMoment = validateRegularizationTiming(body, {
        missingMessage: "All required fields are mandatory.",
        orderMessage: "Punch-out must be greater than punch-in.",
        strictGreater: true,
    });

    const duplicate = await regularizationRepo.findOne({
        _id: { $ne: regularizationId },
        userId: regularization.userId,
        attendanceDate: attendanceMoment.toDate(),
        status: "Pending",
    });
    if (duplicate) {
        throw new AppError("A pending regularization request already exists for this date.", 409);
    }

    const snapshot = await getAttendanceSnapshot(regularization.userId, attendanceMoment);

    regularization.attendanceId = snapshot.attendanceId;
    regularization.attendanceRecordId = snapshot.attendanceRecordId;
    regularization.attendanceDate = attendanceMoment.toDate();
    regularization.currentPunchIn = snapshot.currentPunchIn;
    regularization.currentPunchOut = snapshot.currentPunchOut;
    regularization.requestedPunchIn = requestedPunchIn;
    regularization.requestedPunchOut = requestedPunchOut;
    regularization.requestType = requestType;
    regularization.reason = reason;

    await regularization.save();
    return regularization;
};

export const reviewRegularization = async (actor, regularizationId, { status, reviewComment }) => {
    const regularization = await regularizationRepo.findById(regularizationId);
    if (!regularization) {
        throw new AppError("Regularization request not found.", 404);
    }

    if (regularization.status !== "Pending") {
        throw new AppError(
            `This request has already been ${regularization.status.toLowerCase()}.`,
            400
        );
    }

    if (status === "Rejected") {
        regularization.status = "Rejected";
        regularization.reviewedBy = actor._id;
        regularization.reviewedAt = new Date();
        if (reviewComment !== undefined) {
            regularization.reviewComment = reviewComment;
        }
        await regularization.save();
        return {
            partial: false,
            message: "Regularization request rejected successfully.",
            data: regularization,
        };
    }

    const targetDate = startOfDayIST(regularization.attendanceDate).toDate();
    const targetDateStr = formatDateKeyIST(targetDate);

    const pinDateStr = formatDateKeyIST(regularization.requestedPunchIn);
    const poutDateStr = formatDateKeyIST(regularization.requestedPunchOut);

    if (pinDateStr !== targetDateStr || poutDateStr !== targetDateStr) {
        throw new AppError(
            "Requested punch times do not match the attendance date on this request. Please contact support.",
            400
        );
    }

    if (
        new Date(regularization.requestedPunchOut) <=
        new Date(regularization.requestedPunchIn)
    ) {
        throw new AppError("Requested punch-out must be after punch-in.", 400);
    }

    let attendanceDoc = await attendanceRepo.findOneByUser(regularization.userId);
    if (!attendanceDoc) {
        attendanceDoc = attendanceRepo.build({
            userId: regularization.userId,
            records: [],
            monthlySummary: [],
        });
    }

    let record = attendanceDoc.records.find((r) => moment(r.date).isSame(targetDate, "day"));
    const newPunchIn = new Date(regularization.requestedPunchIn);
    const newPunchOut = new Date(regularization.requestedPunchOut);
    const newTotalHours = Math.floor((newPunchOut - newPunchIn) / 1000);

    if (!record) {
        attendanceDoc.records.push({
            date: targetDate,
            punchIn: newPunchIn,
            punchOut: newPunchOut,
            totalHours: newTotalHours,
        });
    } else {
        record.punchIn = newPunchIn;
        record.punchOut = newPunchOut;
        record.totalHours = newTotalHours;
    }

    updateMonthlySummary(attendanceDoc, targetDate);
    await attendanceDoc.save();

    regularization.status = "Approved";
    regularization.reviewedBy = actor._id;
    regularization.reviewedAt = new Date();
    regularization.attendanceId = attendanceDoc._id;
    if (reviewComment !== undefined) {
        regularization.reviewComment = reviewComment;
    }

    try {
        await regularization.save();
    } catch (saveErr) {
        console.error(
            `Attendance updated for regularization ${regularizationId}, but marking it Approved failed:`,
            saveErr
        );
        return {
            partial: true,
            message:
                "Attendance was updated successfully, but the request status could not be updated. Please retry.",
            error: saveErr.message,
        };
    }

    return {
        partial: false,
        message: "Regularization request approved successfully.",
        data: regularization,
    };
};

export const getAllRegularization = async (actor, queryParams = {}) => {
    const {
        status,
        requestType,
        userId,
        startDate,
        endDate,
        month,
        search,
        page = 1,
        limit = 20,
    } = queryParams;

    const ownId = new mongoose.Types.ObjectId(actor._id);
    const match = {};

    if (userId) {
        if (!mongoose.isValidObjectId(userId)) {
            throw new AppError("Invalid userId.", 400);
        }
        match.userId = { $eq: new mongoose.Types.ObjectId(userId), $ne: ownId };
    } else {
        match.userId = { $ne: ownId };
    }

    if (status) {
        const allowedStatuses = ["Pending", "Approved", "Rejected"];
        if (!allowedStatuses.includes(status)) {
            throw new AppError(`status must be one of: ${allowedStatuses.join(", ")}`, 400);
        }
        match.status = status;
    }

    if (requestType) match.requestType = requestType;

    if (month) {
        if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) {
            throw new AppError("Invalid month. Use YYYY-MM format, for example 2026-08.", 400);
        }
        const [year, monthNumber] = month.split("-").map(Number);
        const monthStart = moment
            .tz({ year, month: monthNumber - 1, day: 1 }, "Asia/Kolkata")
            .startOf("month");
        const monthEnd = monthStart.clone().endOf("month");
        match.attendanceDate = { $gte: monthStart.toDate(), $lte: monthEnd.toDate() };
    }

    if (!month && (startDate || endDate)) {
        match.attendanceDate = {};
        if (startDate) {
            const s = moment.tz(startDate, "Asia/Kolkata").startOf("day");
            if (!s.isValid()) throw new AppError("Invalid startDate.", 400);
            match.attendanceDate.$gte = s.toDate();
        }
        if (endDate) {
            const e = moment.tz(endDate, "Asia/Kolkata").endOf("day");
            if (!e.isValid()) throw new AppError("Invalid endDate.", 400);
            match.attendanceDate.$lte = e.toDate();
        }
        if (
            match.attendanceDate.$gte &&
            match.attendanceDate.$lte &&
            match.attendanceDate.$gte > match.attendanceDate.$lte
        ) {
            throw new AppError("startDate cannot be after endDate.", 400);
        }
    }

    const pageNum = Math.max(parseInt(page, 10) || 1, 1);
    const limitNum = Math.min(Math.max(parseInt(limit, 10) || 20, 1), 100);
    const skip = (pageNum - 1) * limitNum;

    const pipeline = [
        { $match: match },
        {
            $lookup: {
                from: "users",
                localField: "userId",
                foreignField: "_id",
                as: "userId",
            },
        },
        {
            $unwind: {
                path: "$userId",
                preserveNullAndEmptyArrays: true,
            },
        },
    ];

    if (search && String(search).trim()) {
        const re = buildSearchRegex(String(search).trim());
        pipeline.push({
            $match: {
                $or: [
                    { requestType: re },
                    { reason: re },
                    { "userId.name": re },
                    { "userId.email": re },
                ],
            },
        });
    }

    pipeline.push(
        {
            $project: {
                attendanceId: 1,
                attendanceRecordId: 1,
                userId: {
                    _id: "$userId._id",
                    name: "$userId.name",
                    email: "$userId.email",
                    employeeId: "$userId.employeeId",
                },
                attendanceDate: 1,
                currentPunchIn: 1,
                currentPunchOut: 1,
                requestedPunchIn: 1,
                requestedPunchOut: 1,
                requestType: 1,
                reason: 1,
                status: 1,
                reviewedBy: 1,
                reviewComment: 1,
                reviewedAt: 1,
                createdAt: 1,
                updatedAt: 1,
            },
        },
        {
            $facet: {
                data: [{ $sort: { createdAt: -1 } }, { $skip: skip }, { $limit: limitNum }],
                totalCount: [{ $count: "count" }],
            },
        }
    );

    const [result] = await regularizationRepo.aggregate(pipeline);
    const data = result?.data || [];
    const total = result?.totalCount?.[0]?.count || 0;

    return {
        data,
        pagination: buildPaginationMeta(total, pageNum, limitNum, { minTotalPages: 1 }),
    };
};

export const getRegularizationById = async (actor, regularizationId) => {
    const regularization = await regularizationRepo.findById(regularizationId, {
        populate: { path: "userId", select: "name email employeeId" },
        lean: true,
    });

    if (!regularization) {
        throw new AppError("Regularization request not found.", 404);
    }

    if (!canViewRegularizationById(actor, regularization)) {
        throw new AppError("You are not authorized to view this request.", 403);
    }

    return regularization;
};
