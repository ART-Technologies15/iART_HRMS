import LeaveBalanceHistory from "../../models/hrms/LeaveBalanceHistory.js";

/**
 * Pure data-access methods for the LeaveBalanceHistory collection.
 */

export const findByUsersAndPeriod = (userIds, month, year) =>
    LeaveBalanceHistory.find({
        userId: { $in: userIds },
        month,
        year,
    }).lean();
