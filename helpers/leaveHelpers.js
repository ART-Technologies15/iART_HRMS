import moment from "moment";

import Attendance from "../models/Attendance.js";
import Leave from "../models/Leaves.js";
import Calendar from "../models/Calendar.js";

const TIMEZONE = "+05:30";

/* =====================================================
   DATE HELPERS
===================================================== */

export const listDays = (start, end) => {
    const days = [];
    const current = start.clone().startOf("day");

    while (current.isSameOrBefore(end, "day")) {
        days.push(current.clone());
        current.add(1, "day");
    }

    return days;
};

/* =====================================================
   PROVISION PERIOD HELPERS
===================================================== */

// Joined on/before 15th -> same month is provision month 1.
// Joined after 15th -> provision starts from next month.

export const getProvisionMonths = (joiningDate) => {
    if (!joiningDate) return [];

    const joining = moment(joiningDate).utcOffset(TIMEZONE);

    let month = joining.month() + 1;
    let year = joining.year();

    if (joining.date() > 15) {
        month++;

        if (month > 12) {
            month = 1;
            year++;
        }
    }

    const months = [];

    for (let i = 0; i < 3; i++) {
        months.push({ month, year });

        month++;

        if (month > 12) {
            month = 1;
            year++;
        }
    }

    return months;
};

export const isInProvisionPeriod = (joiningDate, month, year) => {
    if (!joiningDate) return false;

    return getProvisionMonths(joiningDate).some(
        (period) =>
            period.month === month && period.year === year
    );
};

/* =====================================================
   CURRENT MONTH LEAVE CALCULATION
===================================================== */

export const calculateCurrentMonthLeave = async (user) => {
    const now = moment().utcOffset(TIMEZONE);

    const monthStart = now.clone().startOf("month");
    const yesterday = now.clone().subtract(1, "day").endOf("day");

    const month = now.month() + 1;
    const year = now.year();

    const openingBalance = user.leaveInfo?.balance ?? 0;

    const inProvision = isInProvisionPeriod(
        user.joiningDate,
        month,
        year
    );

    const emptyResult = {
        month,
        year,
        leaveTaken: 0,
        lop: 0,
        remainingBalance: inProvision ? 1 : openingBalance,
        isProvisionPeriod: inProvision,
    };

    // Exclude today's incomplete attendance.
    const effectiveEnd = moment.min(
        yesterday,
        now.clone().endOf("month")
    );

    if (effectiveEnd.isBefore(monthStart, "day")) {
        return emptyResult;
    }

    /* ---------- JOINING DATE ---------- */

    let effectiveStart = monthStart.clone();

    if (user.joiningDate) {
        const joining = moment(user.joiningDate)
            .utcOffset(TIMEZONE)
            .startOf("day");

        if (joining.isAfter(effectiveStart, "day")) {
            effectiveStart = joining;
        }
    }

    if (effectiveStart.isAfter(effectiveEnd, "day")) {
        return emptyResult;
    }

    const days = listDays(effectiveStart, effectiveEnd);

    /* ---------- CALENDAR NON-WORKING DAYS ---------- */

    const calendar = await Calendar.findOne({
        month,
        year,
    }).lean();

    const nonWorkingDays = new Set(
        (calendar?.nonWorkingDays || []).map((d) => Number(d.day))
    );

    /* ---------- ATTENDANCE MAP ---------- */

    const attendance = await Attendance.findOne({
        userId: user._id,
    }).lean();

    const attendanceMap = new Map();

    attendance?.records?.forEach((record) => {
        if (!record.punchIn) return;

        const date = moment(record.date).utcOffset(TIMEZONE);

        if (
            date.month() + 1 !== month ||
            date.year() !== year
        ) {
            return;
        }

        attendanceMap.set(date.format("YYYY-MM-DD"), record);
    });

    /* ---------- APPROVED LEAVES MAP ---------- */

    const approvedLeaves = await Leave.find({
        userId: user._id,
        status: "approved",
        "leaveDays.date": {
            $gte: monthStart.toDate(),
            $lte: effectiveEnd.toDate(),
        },
    }).lean();

    const leaveMap = new Map();

    approvedLeaves.forEach((leave) => {
        leave.leaveDays.forEach((day) => {
            const date = moment(day.date).utcOffset(TIMEZONE);

            if (
                date.month() + 1 !== month ||
                date.year() !== year ||
                date.isAfter(effectiveEnd, "day")
            ) {
                return;
            }

            leaveMap.set(
                date.format("YYYY-MM-DD"),
                day.type === "half" ? 0.5 : 1
            );
        });
    });

    /* ---------- BUILD DAILY STATUS ---------- */

    const dayStatus = new Map();

    for (const day of days) {
        const dateKey = day.format("YYYY-MM-DD");

        if (nonWorkingDays.has(day.date())) {
            dayStatus.set(dateKey, "Holiday");
            continue;
        }

        const record = attendanceMap.get(dateKey);
        const leaveValue = leaveMap.get(dateKey);

        if (leaveValue !== undefined) {
            const totalHours = record?.totalHours || 0;

            if (totalHours >= 6 * 3600) {
                dayStatus.set(dateKey, "Present");
                continue;
            }

            if (totalHours >= 4 * 3600) {
                dayStatus.set(dateKey, "Half");
                continue;
            }

            dayStatus.set(
                dateKey,
                leaveValue === 0.5 ? "HalfLeave" : "Leave"
            );

            continue;
        }

        if (!record) {
            dayStatus.set(dateKey, "Absent");
            continue;
        }

        const totalHours = record.totalHours || 0;

        if (totalHours < 4 * 3600) {
            dayStatus.set(dateKey, "Absent");
        } else if (totalHours < 6 * 3600) {
            dayStatus.set(dateKey, "Half");
        } else {
            dayStatus.set(dateKey, "Present");
        }
    }

    /* ---------- SANDWICH RULE ---------- */

    const keys = Array.from(dayStatus.keys());

    const isAbsentLike = (status) =>
        status === "Absent" || status === "Leave";

    for (let i = 0; i < keys.length; i++) {
        if (dayStatus.get(keys[i]) !== "Holiday") continue;

        let prev = i - 1;

        while (
            prev >= 0 &&
            dayStatus.get(keys[prev]) === "Holiday"
        ) {
            prev--;
        }

        let next = i + 1;

        while (
            next < keys.length &&
            dayStatus.get(keys[next]) === "Holiday"
        ) {
            next++;
        }

        if (
            prev >= 0 &&
            next < keys.length &&
            isAbsentLike(dayStatus.get(keys[prev])) &&
            isAbsentLike(dayStatus.get(keys[next]))
        ) {
            dayStatus.set(keys[i], "Absent");
        }
    }

    /* ---------- CALCULATE LEAVE USED ---------- */

    let leaveTaken = 0;

    for (const status of dayStatus.values()) {
        if (status === "Absent" || status === "Leave") {
            leaveTaken += 1;
        } else if (
            status === "Half" ||
            status === "HalfLeave"
        ) {
            leaveTaken += 0.5;
        }
    }

    /* ---------- CALCULATE LOP ---------- */

    const lop = inProvision
        ? 0
        : Math.max(leaveTaken - openingBalance, 0);

    const remainingBalance = inProvision
        ? 1
        : Math.max(openingBalance - leaveTaken, 0);

    return {
        month,
        year,
        leaveTaken: Number(leaveTaken.toFixed(2)),
        lop: Number(lop.toFixed(2)),
        remainingBalance: Number(remainingBalance.toFixed(2)),
        isProvisionPeriod: inProvision,
    };
};
