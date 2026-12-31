import Attendance from "../../models/hrms/Attendance.js";
import * as userRepo from "../../repositories/user.repository.js";
import { startOfDayIST } from "../../utils/dateTime.js";
import {
    autoCreateApprovedLeaveForDate,
    findLeaveForExactDate,
} from "../../utils/hrms/leaveSyncHelpers.js";

/**
 * Mark absent users with auto-approved full-day leaves for a target IST date.
 */
export const processAutoAbsentees = async (dateInput) => {
    const targetDate = startOfDayIST(dateInput).toDate();

    const allUsers = await userRepo.find({}, { select: "_id name email" });
    const log = [];

    for (const user of allUsers) {
        const userId = user._id;

        const attendance = await Attendance.findOne({
            userId,
            date: targetDate,
        });

        if (attendance && (attendance.punchIn || attendance.punchOut)) {
            log.push({ user: user.name, status: "present - skipped" });
            continue;
        }

        const leave = await findLeaveForExactDate(userId, targetDate);
        if (leave) {
            log.push({ user: user.name, status: "already on leave - skipped" });
            continue;
        }

        const auto = await autoCreateApprovedLeaveForDate({
            userId,
            date: targetDate,
            units: 1,
            reason: "Auto Absent → Converted to full-day leave",
        });

        log.push({
            user: user.name,
            status: "auto leave created",
            leaveId: auto._id,
        });
    }

    return { targetDate, log };
};
