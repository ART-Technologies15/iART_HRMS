import * as leaveRepo from "../../repositories/hrms/leave.repository.js";
import * as userRepo from "../../repositories/user.repository.js";
import { isAdmin } from "../../constants/roles.js";
import { isAdminOrOwner, isLeaveOwner } from "../../policies/hrms/leave.policy.js";
import { updateLeaveBalanceOnLogin } from "../../utils/hrms/leaveBalanceUtils.js";
import MailService from "./mailService.js";
import { calculateCurrentMonthLeave } from "../../helpers/hrms/leaveHelpers.js";
import { AppError } from "../../utils/AppError.js";

export const applyLeave = async (user, { userId, reason, leaveDays }) => {
    if (!isAdminOrOwner(user, userId)) {
        throw new AppError("You are not authorized to apply leave for this user.", 403);
    }

    for (const d of leaveDays) {
        if (!d.date || !d.type || !["full", "half"].includes(d.type)) {
            throw new AppError(
                "Each leaveDay must contain a valid date and type (full/half).",
                400
            );
        }
    }

    const leaveDates = leaveDays.map((d) => new Date(d.date).toDateString());

    const existing = await leaveRepo.find({
        userId,
        "leaveDays.date": { $in: leaveDates },
        status: { $in: ["pending", "approved"] },
    });

    if (existing.length > 0) {
        const conflict = existing
            .flatMap((l) => l.leaveDays.map((d) => new Date(d.date).toDateString()))
            .filter((d) => leaveDates.includes(d));

        throw new AppError(`Leave already applied for: ${conflict.join(", ")}`, 400);
    }

    const totalDays = leaveDays.reduce((sum, d) => sum + (d.type === "half" ? 0.5 : 1), 0);
    const isAutoApproved = isAdmin(user);

    const leave = await leaveRepo.create({
        userId,
        reason,
        leaveDays,
        totalDays,
        status: isAutoApproved ? "approved" : "pending",
    });

    try {
        MailService.sendLeaveAppliedNotification(leave, totalDays).catch((e) =>
            console.error("Mailer error:", e)
        );
        MailService.sendLeaveAppliedSelfNotification(leave, totalDays).catch((e) =>
            console.error("Mailer error:", e)
        );
    } catch (e) {
        console.error("Failed to queue mail:", e);
    }

    return {
        leave,
        message: isAutoApproved
            ? "Leave applied and auto-approved."
            : "Leave applied successfully. Awaiting approval.",
    };
};

export const updateLeaveStatus = async (user, leaveId, { action, rejectionReason }) => {
    const leave = await leaveRepo.findById(leaveId);
    if (!leave) {
        throw new AppError("Leave record not found", 404);
    }

    const admin = isAdmin(user);
    const owner = isLeaveOwner(user, leave);

    if (action === "cancel") {
        if (!owner) throw new AppError("Only the leave owner can cancel", 403);
        if (leave.status === "rejected") {
            throw new AppError("Rejected leave cannot be cancelled", 400);
        }
        if (leave.status === "cancelled") {
            throw new AppError("Leave already cancelled", 400);
        }

        leave.status = "cancelled";
        await leave.save();
        return { leave, message: "Leave cancelled successfully" };
    }

    if (action === "reapply") {
        if (!owner) throw new AppError("Only the leave owner can reapply", 403);
        if (leave.status !== "cancelled") {
            throw new AppError("Only cancelled leave can be reapplied", 400);
        }

        leave.status = "pending";
        await leave.save();
        return { leave, message: "Leave moved back to pending" };
    }

    if (!admin) {
        throw new AppError("Only admin can update leave status", 403);
    }

    if (leave.status === "cancelled") {
        throw new AppError("Admin cannot modify cancelled leave", 400);
    }

    const validAdminActions = ["approved", "rejected", "pending"];
    if (!validAdminActions.includes(action)) {
        throw new AppError("Invalid action for admin", 400);
    }

    if (action === "rejected") {
        if (!rejectionReason || !rejectionReason.trim()) {
            throw new AppError("Rejection reason is required", 400);
        }
        leave.rejectionReason = rejectionReason.trim();
    } else {
        leave.rejectionReason = null;
    }

    leave.status = action;
    await leave.save();

    return { leave, message: `Leave status updated to ${action}` };
};

export const updatePendingLeave = async (user, leaveId, { reason, leaveDays }) => {
    for (const day of leaveDays) {
        if (!day.date || !day.type) {
            throw new AppError("Each leave day must have date and type", 400);
        }
        if (!["full", "half"].includes(day.type)) {
            throw new AppError("Leave type must be 'full' or 'half'", 400);
        }
        const normalizedDate = new Date(day.date);
        if (Number.isNaN(normalizedDate.getTime())) {
            throw new AppError("Invalid date format", 400);
        }
    }

    const leave = await leaveRepo.findById(leaveId);
    if (!leave) {
        throw new AppError("Leave request not found", 404);
    }

    if (!isLeaveOwner(user, leave)) {
        throw new AppError("You can only edit your own leave requests", 403);
    }

    if (leave.status !== "pending") {
        throw new AppError("Only pending leaves can be edited", 400);
    }

    leave.reason = reason.trim();
    leave.leaveDays = leaveDays.map((day) => ({
        date: new Date(day.date),
        type: day.type,
    }));

    await leave.save();
    return leave;
};

export const getMyLeaves = async (currentUser, targetUserId, { startDate, endDate } = {}) => {
    if (!isAdminOrOwner(currentUser, targetUserId)) {
        throw new AppError("You are not authorized to view these leave records.", 403);
    }

    const user = await userRepo.findById(targetUserId, {
        select: "leaveInfo joiningDate",
        lean: true,
    });
    if (!user) {
        throw new AppError("User not found.", 404);
    }

    if ((startDate && !endDate) || (!startDate && endDate)) {
        throw new AppError("Both startDate and endDate are required.", 400);
    }

    if (startDate && endDate) {
        const start = new Date(startDate);
        const end = new Date(endDate);
        if (
            Number.isNaN(start.getTime()) ||
            Number.isNaN(end.getTime()) ||
            start > end
        ) {
            throw new AppError("Invalid date range.", 400);
        }
    }

    const query = { userId: targetUserId };
    if (startDate && endDate) {
        query["leaveDays.date"] = {
            $gte: new Date(startDate),
            $lte: new Date(endDate),
        };
    }

    const leaves = await leaveRepo.find(query, { sort: { createdAt: -1 }, lean: true });

    const summary = {
        totalLeaves: leaves.length,
        pending: 0,
        approved: 0,
        rejected: 0,
        cancelled: 0,
    };

    leaves.forEach((leave) => {
        if (Object.prototype.hasOwnProperty.call(summary, leave.status)) {
            summary[leave.status] += 1;
        }
    });

    const currentMonth = await calculateCurrentMonthLeave(user);

    return {
        count: leaves.length,
        leaveBalance: {
            balance: user.leaveInfo?.balance ?? 0,
            extraLOP: user.leaveInfo?.extraLOP ?? 0,
            updatedOn: user.leaveInfo?.updatedOn ?? null,
        },
        currentMonth,
        summary,
        leaves,
    };
};

export const getLeavesForAdmin = async ({ date } = {}) => {
    const query = {};
    if (date) {
        const day = new Date(date);
        day.setHours(0, 0, 0, 0);

        const nextDay = new Date(day);
        nextDay.setDate(nextDay.getDate() + 1);

        query["leaveDays.date"] = { $gte: day, $lt: nextDay };
    }

    return leaveRepo.find(query, {
        populate: { path: "userId", select: "name email department designation" },
        sort: { createdAt: -1 },
    });
};

export const getLeavesByDate = async (user, { date, type, status } = {}) => {
    if (!date) {
        throw new AppError("Date is required to fetch leave records.", 400);
    }

    if (!isAdmin(user)) {
        throw new AppError("You are not authorized to access this resource.", 403);
    }

    const targetDate = new Date(date);
    targetDate.setHours(0, 0, 0, 0);

    const query = { "leaveDays.date": targetDate };
    if (type) query["leaveDays.type"] = type;
    if (status) query.status = status;

    const leaves = await leaveRepo.find(query, {
        populate: { path: "userId", select: "name email department role" },
        sort: { "userId.name": 1 },
    });

    if (!leaves.length) {
        return { empty: true, leaves: [] };
    }

    const summary = {
        total: leaves.length,
        approved: 0,
        pending: 0,
        rejected: 0,
        cancelled: 0,
        totalFreeDays: 0,
        totalPaidDays: 0,
    };

    for (const l of leaves) {
        summary[l.status] = (summary[l.status] || 0) + 1;
        summary.totalFreeDays += l.freeDaysUsed || 0;
        summary.totalPaidDays += l.paidDaysUsed || 0;
    }

    return {
        empty: false,
        date: targetDate.toDateString(),
        summary,
        leaves,
    };
};

export const getMyLeaveSummary = async (currentUser, targetUserId) => {
    if (!isAdminOrOwner(currentUser, targetUserId)) {
        throw new AppError("You are not authorized to view this leave summary.", 403);
    }

    const leaves = await leaveRepo.find({ userId: targetUserId });

    const summary = {
        pendingLeaves: 0,
        approvedFreeDays: 0,
        approvedPaidDays: 0,
        cancelledLeaves: 0,
        rejectedLeaves: 0,
        totalLeaveRequests: leaves.length,
    };

    leaves.forEach((leave) => {
        if (leave.status === "pending") summary.pendingLeaves++;
        if (leave.status === "approved") {
            summary.approvedFreeDays += leave.freeDaysUsed || 0;
            summary.approvedPaidDays += leave.paidDaysUsed || 0;
        }
        if (leave.status === "cancelled") summary.cancelledLeaves++;
        if (leave.status === "rejected") summary.rejectedLeaves++;
    });

    const balance = await leaveRepo.findBalanceByUserId(targetUserId);
    summary.availableFreeLeaves =
        (balance?.totalFreeEarned || 0) - (balance?.totalFreeUsed || 0);

    return summary;
};

export const getLeaveBalance = async (currentUser, targetUserId) => {
    if (!isAdminOrOwner(currentUser, targetUserId)) {
        throw new AppError("You are not authorized to view this leave balance.", 403);
    }

    const balance = await updateLeaveBalanceOnLogin(targetUserId);
    return {
        carryForward: balance.carryForward,
        monthlyLeaves: balance.monthlyLeaves,
        extraUsed: balance.extraUsed,
        availableFree: balance.carryForward + balance.monthlyLeaves,
    };
};
