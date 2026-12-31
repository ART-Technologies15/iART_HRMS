import moment from "moment-timezone";
import * as attendanceRepo from "../../repositories/hrms/attendance.repository.js";
import * as attendanceAuditRepo from "../../repositories/hrms/attendanceAudit.repository.js";
import * as calendarRepo from "../../repositories/hrms/calendar.repository.js";
import * as leaveRepo from "../../repositories/hrms/leave.repository.js";
import * as leaveBalanceHistoryRepo from "../../repositories/hrms/leaveBalanceHistory.repository.js";
import * as regularizationRepo from "../../repositories/hrms/regularization.repository.js";
import * as userRepo from "../../repositories/user.repository.js";
import { canViewDashboardStats, isSelfTarget } from "../../policies/hrms/attendance.policy.js";
import { isNonWorkingDay } from "../../utils/hrms/calendarUtils.js";
import { updateMonthlySummary } from "../../utils/updateMonthlySummary.js";
import { buildDashboardStats } from "../../helpers/hrms/attendanceStats.js";
import { buildPaginationMeta } from "../../utils/pagination.js";
import { formatDateKeyIST, nowIST as getNowIST, startOfDayIST, toIST } from "../../utils/dateTime.js";
import { AppError } from "../../utils/AppError.js";

const ONTIME_THRESHOLD_MINUTES = 10 * 60; // 10:00 AM / 600 mins
const FOUR_HOURS = 4 * 60 * 60;
const SIX_HOURS = 6 * 60 * 60;

const getOnTimeStatus = (punchInDate) => {
    if (!punchInDate) return null;
    const ist = toIST(punchInDate);
    return ist.hours() * 60 + ist.minutes() <= ONTIME_THRESHOLD_MINUTES;
};

const listDays = (start, end) => {
    const days = [];
    const cur = new Date(start);
    while (cur <= end) {
        days.push(new Date(cur));
        cur.setDate(cur.getDate() + 1);
    }
    return days;
};

const calculateStoredOrLiveSeconds = (record, targetDateKey, todayKey, nowMs) => {
    const punchIn = new Date(record.punchIn);
    const punchOut = record.punchOut ? new Date(record.punchOut) : null;

    if (punchOut) {
        return record.totalHours != null
            ? Math.max(0, Number(record.totalHours) || 0)
            : Math.max(0, Math.floor((punchOut.getTime() - punchIn.getTime()) / 1000));
    }
    if (targetDateKey === todayKey) {
        return Math.max(0, Math.floor((nowMs - punchIn.getTime()) / 1000));
    }
    return 0;
};

export const punchIn = async (userId) => {
    const nowIST = getNowIST();
    const today = nowIST.clone().startOf("day").toDate();
    const autoActions = { autoClosedDays: [] };

    if (await isNonWorkingDay(today)) {
        throw new AppError("Punch-in is disabled on non-working days.", 400);
    }

    let attendanceDoc = await attendanceRepo.findOneByUser(userId);
    if (!attendanceDoc) {
        attendanceDoc = await attendanceRepo.create({
            userId,
            records: [],
            monthlySummary: [],
        });
    }

    const findRecord = (date) =>
        attendanceDoc.records.find((r) => moment(r.date).isSame(date, "day"));

    const openRecords = attendanceDoc.records.filter(
        (r) => moment(r.date).isBefore(today, "day") && r.punchIn && !r.punchOut
    );

    for (const record of openRecords) {
        const defaultOut = toIST(record.date)
            .hour(19)
            .minute(0)
            .second(0);

        const totalSeconds = Math.floor(
            moment.duration(defaultOut.diff(moment(record.punchIn))).asSeconds()
        );

        record.punchOut = defaultOut.toDate();
        record.totalHours = Math.max(totalSeconds, 0);

        autoActions.autoClosedDays.push({
            date: record.date,
            punchOut: record.punchOut,
            totalSeconds: record.totalHours,
        });
    }

    const todayRecord = findRecord(today);
    if (todayRecord && todayRecord.punchIn) {
        throw new AppError("You have already punched in today.", 400);
    }

    if (!todayRecord) {
        attendanceDoc.records.push({
            date: today,
            punchIn: nowIST.toDate(),
            totalHours: 0,
        });
    } else {
        todayRecord.punchIn = nowIST.toDate();
    }

    await attendanceDoc.save();
    return { punchInTime: nowIST.toDate(), autoActions };
};

export const punchOut = async (userId) => {
    const nowIST = getNowIST();
    const today = nowIST.clone().startOf("day").toDate();

    const attendanceDoc = await attendanceRepo.findOneByUser(userId);
    if (!attendanceDoc) {
        throw new AppError("No attendance record found. Please punch in first.", 400);
    }

    const record = attendanceDoc.records.find((r) => moment(r.date).isSame(today, "day"));
    if (!record) throw new AppError("No punch-in found for today.", 400);
    if (!record.punchIn) throw new AppError("Cannot punch out without punch in.", 400);
    if (record.punchOut) throw new AppError("Punch-out already recorded for today.", 400);

    record.punchOut = nowIST.toDate();
    record.totalHours = Math.floor((record.punchOut - record.punchIn) / 1000);

    updateMonthlySummary(attendanceDoc, record.date);
    await attendanceDoc.save();

    return record.totalHours;
};

export const updateAttendance = async (actor, body, reqMeta = {}) => {
    const { userId, date, punchIn, punchOut, remarks } = body;

    if (isSelfTarget(actor, userId)) {
        throw new AppError("You cannot modify your own attendance.", 403);
    }

    const isClearRequest = punchIn === null && punchOut === null;
    if (!isClearRequest && !punchIn && !punchOut) {
        throw new AppError(
            "At least punchIn or punchOut must be provided unless clearing the record.",
            400
        );
    }

    if (!isClearRequest && !punchIn && punchOut) {
        throw new AppError("Cannot set punchOut without punchIn.", 400);
    }

    const targetDate = startOfDayIST(date).toDate();
    const targetDateStr = formatDateKeyIST(targetDate);

    if (punchIn && formatDateKeyIST(punchIn) !== targetDateStr) {
        throw new AppError("Punch-in time does not match the attendance date.", 400);
    }

    if (punchOut && formatDateKeyIST(punchOut) !== targetDateStr) {
        throw new AppError("Punch-out time does not match the attendance date.", 400);
    }

    let attendanceDoc = await attendanceRepo.findOneByUser(userId);
    if (!attendanceDoc) {
        attendanceDoc = await attendanceRepo.create({
            userId,
            records: [],
            monthlySummary: [],
        });
    }

    let record = attendanceDoc.records.find((r) => moment(r.date).isSame(targetDate, "day"));
    const recordExists = !!record;

    const previousPunchIn = record?.punchIn ?? null;
    const previousPunchOut = record?.punchOut ?? null;
    const newPunchInDate = punchIn ? new Date(punchIn) : null;
    const newPunchOutDate = punchOut ? new Date(punchOut) : null;

    const attendanceChanged =
        previousPunchIn?.getTime() !== newPunchInDate?.getTime() ||
        previousPunchOut?.getTime() !== newPunchOutDate?.getTime();

    if (!attendanceChanged) {
        throw new AppError("No changes detected.", 400);
    }

    if (!record) {
        const totalHours =
            newPunchInDate && newPunchOutDate
                ? Math.floor((newPunchOutDate - newPunchInDate) / 1000)
                : 0;

        attendanceDoc.records.push({
            date: targetDate,
            punchIn: isClearRequest ? null : newPunchInDate,
            punchOut: isClearRequest ? null : newPunchOutDate,
            totalHours: isClearRequest ? 0 : totalHours,
        });

        record = attendanceDoc.records[attendanceDoc.records.length - 1];
    }

    if (isClearRequest) {
        record.punchIn = null;
        record.punchOut = null;
        record.totalHours = 0;
    } else {
        if (punchIn) record.punchIn = new Date(punchIn);
        if (punchOut) record.punchOut = new Date(punchOut);
        record.totalHours =
            record.punchIn && record.punchOut
                ? Math.floor((record.punchOut - record.punchIn) / 1000)
                : 0;
    }

    updateMonthlySummary(attendanceDoc, targetDate);
    await attendanceDoc.save();

    await attendanceAuditRepo.create({
        attendanceId: attendanceDoc._id,
        attendanceRecordId: record._id,
        employeeId: userId,
        updatedBy: actor._id,
        updaterRole: actor.role,
        action: isClearRequest ? "Cleared" : recordExists ? "Updated" : "Created",
        previousPunchIn,
        previousPunchOut,
        newPunchIn: record.punchIn,
        newPunchOut: record.punchOut,
        remarks: remarks || "",
        ipAddress: reqMeta.ipAddress,
        userAgent: reqMeta.userAgent,
    });

    return record;
};

export const getAttendanceRecord = async (userId, queryParams = {}) => {
    let { month, year, startDate, endDate } = queryParams;
    const nowIST = getNowIST();
    const hasRange = startDate || endDate;

    let rangeStart;
    let rangeEnd;

    if (hasRange) {
        rangeStart = startDate
            ? startOfDayIST(startDate)
            : nowIST.clone().startOf("month");
        rangeEnd = endDate
            ? toIST(endDate).endOf("day")
            : nowIST.clone().endOf("day");
    } else {
        month = month ? parseInt(month, 10) : nowIST.month() + 1;
        year = year ? parseInt(year, 10) : nowIST.year();

        const reqStart = toIST({ year, month: month - 1 }).startOf("month");
        const reqEnd = reqStart.clone().endOf("month");
        const today = nowIST.clone().startOf("day");

        if (reqStart.isAfter(today, "day")) {
            return [];
        }

        rangeStart = reqStart;
        rangeEnd = reqEnd.isAfter(today) ? today : reqEnd;
    }

    const days = listDays(rangeStart.toDate(), rangeEnd.toDate());

    const [approvedLeaves, calendarDocs, attDoc, regularizations] = await Promise.all([
        leaveRepo.find(
            {
                userId,
                status: "approved",
                "leaveDays.date": {
                    $gte: rangeStart.toDate(),
                    $lte: rangeEnd.toDate(),
                },
            },
            { lean: true }
        ),
        calendarRepo.findByFilter(
            {
                year: { $in: [rangeStart.year(), rangeEnd.year()] },
                month: { $in: [rangeStart.month() + 1, rangeEnd.month() + 1] },
            },
            { lean: true }
        ),
        attendanceRepo.findOneByUser(userId, { lean: true }),
        regularizationRepo.findByUserAndRange(userId, rangeStart.toDate(), rangeEnd.toDate()),
    ]);

    const leaveSet = new Set();
    approvedLeaves.forEach((leave) => {
        leave.leaveDays.forEach((d) => {
            leaveSet.add(formatDateKeyIST(d.date));
        });
    });

    const holidayMap = new Map();
    calendarDocs.forEach((cal) => {
        cal.nonWorkingDays.forEach((d) => {
            const key = formatDateKeyIST({ year: cal.year, month: cal.month - 1, day: d.day });
            holidayMap.set(key, d.reason);
        });
    });

    const attendanceId = attDoc?._id || null;
    const recMap = new Map();
    if (attDoc?.records?.length) {
        attDoc.records.forEach((r) => {
            recMap.set(formatDateKeyIST(r.date), r);
        });
    }

    const regularizationMap = new Map();
    regularizations.forEach((r) => {
        const key = formatDateKeyIST(r.attendanceDate);
        if (!regularizationMap.has(key)) {
            regularizationMap.set(key, r);
        }
    });

    const todayKey = nowIST.format("YYYY-MM-DD");

    return days
        .map((d) => {
            const dayKey = formatDateKeyIST(d);
            const rec = recMap.get(dayKey);
            const hasAttendance = !!rec;
            const existingRegularization = regularizationMap.get(dayKey) || null;
            const hasRegularization = !!existingRegularization;

            let totalSeconds = 0;
            if (hasAttendance) {
                const punchIn = rec.punchIn ? new Date(rec.punchIn) : null;
                const punchOut = rec.punchOut ? new Date(rec.punchOut) : null;

                if (punchIn && punchOut) {
                    totalSeconds = rec.totalHours || Math.floor((punchOut - punchIn) / 1000);
                } else if (punchIn && dayKey === todayKey) {
                    totalSeconds = Math.max(0, moment().diff(moment(punchIn), "seconds"));
                }
            }

            let attendanceStatus = "Absent";
            if (totalSeconds >= SIX_HOURS) {
                attendanceStatus = "Present (Full Day)";
            } else if (totalSeconds >= FOUR_HOURS) {
                attendanceStatus = "Present (Half Day)";
            }

            if (hasAttendance) {
                return {
                    attendanceId,
                    recordId: rec._id,
                    date: dayKey,
                    punchIn: rec.punchIn,
                    punchOut: rec.punchOut,
                    totalHours: totalSeconds,
                    status: attendanceStatus,
                    onTime: getOnTimeStatus(rec.punchIn),
                    holiday: holidayMap.get(dayKey) || null,
                    onLeave: leaveSet.has(dayKey),
                    hasRegularization,
                    ...(hasRegularization && { regularization: existingRegularization }),
                };
            }

            if (leaveSet.has(dayKey)) {
                return {
                    attendanceId,
                    recordId: null,
                    date: dayKey,
                    punchIn: "",
                    punchOut: "",
                    totalHours: 0,
                    status: "On Leave",
                    onTime: null,
                    hasRegularization,
                    ...(hasRegularization && { regularization: existingRegularization }),
                };
            }

            if (holidayMap.has(dayKey)) {
                return {
                    attendanceId,
                    recordId: null,
                    date: dayKey,
                    punchIn: "",
                    punchOut: "",
                    totalHours: 0,
                    status: `Holiday (${holidayMap.get(dayKey)})`,
                    onTime: null,
                    hasRegularization,
                    ...(hasRegularization && { regularization: existingRegularization }),
                };
            }

            return {
                attendanceId,
                recordId: null,
                date: dayKey,
                punchIn: "",
                punchOut: "",
                totalHours: 0,
                status: "Absent",
                onTime: null,
                hasRegularization,
                ...(hasRegularization && { regularization: existingRegularization }),
            };
        })
        .sort((a, b) => new Date(b.date) - new Date(a.date));
};

export const getMonthlyWorkingHours = async (userId, { month, year } = {}) => {
    const nowIST = getNowIST();
    const targetMonth = month ? parseInt(month, 10) : nowIST.month() + 1;
    const targetYear = year ? parseInt(year, 10) : nowIST.year();

    const attendanceDoc = await attendanceRepo.findOneByUser(userId, { lean: true });
    if (!attendanceDoc || !attendanceDoc.monthlySummary?.length) {
        return {
            message: "No working hours found for this month.",
            data: { userId, month: targetMonth, year: targetYear, totalWorkingSeconds: 0 },
        };
    }

    const summaryEntry = attendanceDoc.monthlySummary.find(
        (m) => m.month === targetMonth && m.year === targetYear
    );

    return {
        message: "Monthly working hours fetched.",
        data: {
            userId,
            month: targetMonth,
            year: targetYear,
            totalWorkingSeconds: summaryEntry?.totalHours || 0,
        },
    };
};

export const getOntimeAndLatePercentage = async (userId, { month, year } = {}) => {
    const nowIST = getNowIST();
    const targetMonth = month ? parseInt(month, 10) : nowIST.month() + 1;
    const targetYear = year ? parseInt(year, 10) : nowIST.year();

    const attendanceDoc = await attendanceRepo.findOneByUser(userId, { lean: true });
    const monthName = moment({ year: targetYear, month: targetMonth - 1 }).format("MMMM");

    const emptyData = {
        month: monthName,
        year: targetYear,
        onTime: { percentage: "0%", change: "0%" },
        late: { percentage: "0%", change: "0%" },
        recordsAnalyzed: 0,
    };

    if (!attendanceDoc?.records?.length) return emptyData;

    const filtered = attendanceDoc.records.filter((r) => {
        const d = toIST(r.date);
        return d.month() + 1 === targetMonth && d.year() === targetYear && r.punchIn;
    });

    if (filtered.length === 0) return emptyData;

    const onTimeCount = filtered.filter((r) => {
        const t = new Date(r.punchIn);
        const mins = t.getHours() * 60 + t.getMinutes();
        return mins <= ONTIME_THRESHOLD_MINUTES;
    }).length;

    const total = filtered.length;
    const onTimePct = ((onTimeCount / total) * 100).toFixed(2) + "%";
    const latePct = (100 - parseFloat(onTimePct)).toFixed(2) + "%";

    return {
        month: monthName,
        year: targetYear,
        onTime: { percentage: onTimePct, change: "0%" },
        late: { percentage: latePct, change: "0%" },
        recordsAnalyzed: total,
    };
};

export const getDashboardStats = async (actor, targetUserId) => {
    if (!canViewDashboardStats(actor, targetUserId)) {
        throw new AppError("Not allowed", 403);
    }
    const doc = await attendanceRepo.findOneByUser(targetUserId, { select: "records", lean: true });
    return buildDashboardStats(doc?.records || []);
};

export const getAttendanceByDateForAdmin = async (date) => {
    const nowIST = getNowIST();
    const targetDate = date ? toIST(date) : nowIST.clone();

    if (!targetDate.isValid()) {
        throw new AppError("Invalid attendance date.", 400);
    }

    const dayStart = targetDate.clone().startOf("day").toDate();
    const isHoliday = await isNonWorkingDay(dayStart);

    const users = await userRepo.find(
        { isActive: true, role: { $ne: "admin" } },
        { select: "_id name email role", lean: true }
    );
    const userIds = users.map((u) => u._id);

    const attendanceDocs = await attendanceRepo.findByUsers(userIds);
    const attMap = new Map();
    attendanceDocs.forEach((doc) => {
        doc.records?.forEach((r) => {
            if (toIST(r.date).isSame(targetDate, "day")) {
                attMap.set(String(doc.userId), r);
            }
        });
    });

    const todayKey = nowIST.format("YYYY-MM-DD");
    const targetDateKey = targetDate.format("YYYY-MM-DD");

    const data = users.map((u) => {
        const record = attMap.get(String(u._id));

        if (isHoliday) {
            return {
                userId: u._id,
                name: u.name,
                punchIn: "",
                punchOut: "",
                totalHours: 0,
                status: "Holiday",
                onTime: null,
            };
        }

        if (!record?.punchIn) {
            return {
                userId: u._id,
                name: u.name,
                punchIn: "",
                punchOut: "",
                totalHours: 0,
                status: "Absent",
                onTime: null,
            };
        }

        const punchIn = new Date(record.punchIn);
        const punchOut = record.punchOut ? new Date(record.punchOut) : null;
        const totalSeconds = calculateStoredOrLiveSeconds(
            record,
            targetDateKey,
            todayKey,
            nowIST.valueOf()
        );

        let status = "Absent";
        if (totalSeconds >= SIX_HOURS) status = "Present";
        else if (totalSeconds >= FOUR_HOURS) status = "Half Day";

        const punchInIST = toIST(punchIn);
        const mins = punchInIST.hours() * 60 + punchInIST.minutes();

        return {
            userId: u._id,
            name: u.name,
            punchIn,
            punchOut: punchOut || "",
            totalHours: totalSeconds,
            status,
            onTime: mins <= ONTIME_THRESHOLD_MINUTES,
            percent: Number(((totalSeconds / (8 * 3600)) * 100).toFixed(2)),
        };
    });

    return { date: targetDateKey, isHoliday, count: data.length, data };
};

export const getColleaguesAttendanceByDate = async (actor, queryParams = {}) => {
    const { date, page = 1, limit = 20, search = "", status } = queryParams;

    const nowIST = getNowIST();
    const targetDate = date
        ? moment(date, "YYYY-MM-DD", true).utcOffset("+05:30")
        : nowIST.clone();

    if (!targetDate.isValid()) {
        throw new AppError("Invalid attendance date. Use YYYY-MM-DD.", 400);
    }

    const allowedStatuses = ["Full Day", "Half Day", "Punch In", "Leave", "Absent", "Holiday"];
    if (status && !allowedStatuses.includes(status)) {
        throw new AppError(`Status must be one of: ${allowedStatuses.join(", ")}`, 400);
    }

    const pageNum = Math.max(parseInt(page, 10) || 1, 1);
    const limitNum = Math.min(Math.max(parseInt(limit, 10) || 20, 1), 100);
    const skip = (pageNum - 1) * limitNum;

    const dayStart = targetDate.clone().startOf("day").toDate();
    const dayEnd = targetDate.clone().endOf("day").toDate();
    const isHoliday = await isNonWorkingDay(dayStart);

    const users = await userRepo.find(
        { _id: { $ne: actor._id }, isActive: true, role: { $ne: "admin" } },
        { select: "_id name role employeeId", lean: true }
    );
    const userIds = users.map((u) => u._id);

    const todayKey = nowIST.format("YYYY-MM-DD");
    const targetDateKey = targetDate.format("YYYY-MM-DD");

    const [attendanceDocs, leaves] = await Promise.all([
        attendanceRepo.findByUsers(userIds),
        leaveRepo.find(
            {
                userId: { $in: userIds },
                status: { $in: ["pending", "approved"] },
                "leaveDays.date": { $gte: dayStart, $lte: dayEnd },
            },
            { lean: true }
        ),
    ]);

    const attMap = new Map();
    attendanceDocs.forEach((doc) => {
        doc.records?.forEach((record) => {
            if (toIST(record.date).isSame(targetDate, "day")) {
                attMap.set(String(doc.userId), record);
            }
        });
    });

    const leaveUserSet = new Set();
    leaves.forEach((leave) => {
        const hasTargetDay = leave.leaveDays?.some(
            (d) => formatDateKeyIST(d.date) === targetDateKey
        );
        if (hasTargetDay) leaveUserSet.add(String(leave.userId));
    });

    let data = users.map((user) => {
        const record = attMap.get(String(user._id));
        let attendanceStatus = "Absent";
        let totalSeconds = 0;

        if (isHoliday) {
            attendanceStatus = "Holiday";
        } else if (record?.punchIn) {
            totalSeconds = calculateStoredOrLiveSeconds(
                record,
                targetDateKey,
                todayKey,
                nowIST.valueOf()
            );

            if (totalSeconds >= SIX_HOURS) attendanceStatus = "Full Day";
            else if (totalSeconds >= FOUR_HOURS) attendanceStatus = "Half Day";
            else attendanceStatus = "Punch In";
        } else if (leaveUserSet.has(String(user._id))) {
            attendanceStatus = "Leave";
        }

        return {
            userId: user._id,
            name: user.name,
            role: user.role,
            employeeId: user.employeeId || "",
            status: attendanceStatus,
            totalHours: totalSeconds,
            totalWorkingHours: Number((totalSeconds / 3600).toFixed(2)),
        };
    });

    if (search && String(search).trim()) {
        const searchTerm = String(search).trim().toLowerCase();
        data = data.filter((item) =>
            [item.name, item.role].some((value) =>
                String(value || "").toLowerCase().includes(searchTerm)
            )
        );
    }

    if (status) {
        data = data.filter((item) => item.status === status);
    }

    const statusRank = {
        "Full Day": 0,
        "Half Day": 1,
        "Punch In": 2,
        Leave: 3,
        Absent: 4,
        Holiday: 5,
    };

    data.sort((a, b) => {
        if (b.totalHours !== a.totalHours) return b.totalHours - a.totalHours;
        const rankDiff = (statusRank[a.status] ?? 99) - (statusRank[b.status] ?? 99);
        if (rankDiff !== 0) return rankDiff;
        return String(a.name || "").localeCompare(String(b.name || ""));
    });

    const total = data.length;
    const paginatedData = data.slice(skip, skip + limitNum);

    return {
        date: targetDateKey,
        isHoliday,
        count: paginatedData.length,
        data: paginatedData,
        pagination: buildPaginationMeta(total, pageNum, limitNum, { minTotalPages: 1 }),
    };
};

export const getTodayAttendanceStatus = async (userId) => {
    const nowIST = getNowIST();
    const today = nowIST.clone().startOf("day").toDate();

    if (await isNonWorkingDay(today)) {
        return { isHoliday: true, punchedIn: false, punchedOut: false, totalSeconds: 0 };
    }

    const attendanceDoc = await attendanceRepo.findOneByUser(userId, { lean: true });
    if (!attendanceDoc) {
        return { punchedIn: false, punchedOut: false, totalSeconds: 0 };
    }

    const todayRecord = attendanceDoc.records.find((r) => moment(r.date).isSame(today, "day"));
    if (!todayRecord || !todayRecord.punchIn) {
        return { punchedIn: false, punchedOut: false, totalSeconds: 0 };
    }

    const { punchIn, punchOut } = todayRecord;
    if (!punchOut) {
        const liveSeconds = Math.floor((Date.now() - new Date(punchIn).getTime()) / 1000);
        return {
            punchedIn: true,
            punchedOut: false,
            punchInTime: punchIn,
            totalSeconds: liveSeconds,
        };
    }

    return {
        punchedIn: true,
        punchedOut: true,
        punchInTime: punchIn,
        punchOutTime: punchOut,
        totalSeconds: todayRecord.totalHours || 0,
    };
};

export const getMonthlyAttendanceForAdmin = async (queryParams = {}) => {
    let { month, year, role = "employee/hr" } = queryParams;

    if (!month || !year) {
        throw new AppError("Month and year are required. Example: ?month=9&year=2024", 400);
    }

    const requestedMonth = Number(month);
    const requestedYear = Number(year);

    if (
        !Number.isInteger(requestedMonth) ||
        requestedMonth < 1 ||
        requestedMonth > 12 ||
        !Number.isInteger(requestedYear) ||
        requestedYear < 1900
    ) {
        throw new AppError("Invalid month or year.", 400);
    }

    const monthIdx = requestedMonth - 1;
    const startOfMonth = moment.tz({ year: requestedYear, month: monthIdx, day: 1 }, "Asia/Kolkata");
    const totalDays = startOfMonth.clone().endOf("month").date();

    const userQuery = { isActive: true, role: { $ne: "admin" } };
    if (role === "employee/hr" || role === "employee" || role === "hr") {
        userQuery.role = { $in: ["employee", "hr"] };
    } else if (role === "intern" || role === "trainee") {
        userQuery.role = role;
    }

    const users = await userRepo.find(userQuery, { lean: true });
    const userIds = users.map((u) => u._id);

    const [attendanceDocs, leaveHistoryDocs] = await Promise.all([
        attendanceRepo.findByUsers(userIds),
        leaveBalanceHistoryRepo.findByUsersAndPeriod(userIds, requestedMonth, requestedYear),
    ]);

    const attendanceMap = new Map();
    attendanceDocs.forEach((doc) => attendanceMap.set(String(doc.userId), doc.records || []));

    const leaveHistoryMap = new Map();
    leaveHistoryDocs.forEach((h) => leaveHistoryMap.set(String(h.userId), h));

    const nowIST = moment.tz("Asia/Kolkata");
    const todayKey = nowIST.format("YYYY-MM-DD");
    const currentMonth = nowIST.month() + 1;
    const currentYear = nowIST.year();
    const isCurrentMonth = requestedMonth === currentMonth && requestedYear === currentYear;
    const previousMonth = currentMonth === 1 ? 12 : currentMonth - 1;
    const previousMonthYear = currentMonth === 1 ? currentYear - 1 : currentYear;

    const getLeaveFigures = (u) => {
        const history = leaveHistoryMap.get(String(u._id));
        if (isCurrentMonth) {
            return { balance: u.leaveInfo?.balance ?? "-", extraLOP: "-" };
        }
        if (requestedMonth === previousMonth && requestedYear === previousMonthYear) {
            return {
                balance: history ? history.openingBalance : "-",
                extraLOP: history ? history.extraLOP : u.leaveInfo?.extraLOP ?? "-",
            };
        }
        if (history) {
            return { balance: history.openingBalance, extraLOP: history.extraLOP };
        }
        return { balance: "-", extraLOP: "-" };
    };

    const joiningDateMap = new Map();
    users.forEach((u) => {
        joiningDateMap.set(
            String(u._id),
            u.joiningDate ? moment.tz(u.joiningDate, "Asia/Kolkata").startOf("day") : null
        );
    });

    const holidayCache = new Map();
    for (let d = 1; d <= totalDays; d++) {
        const date = moment.tz({ year: requestedYear, month: monthIdx, day: d }, "Asia/Kolkata");
        holidayCache.set(date.format("YYYY-MM-DD"), await isNonWorkingDay(date.toDate()));
    }

    const result = [];
    for (let d = 1; d <= totalDays; d++) {
        const date = moment.tz({ year: requestedYear, month: monthIdx, day: d }, "Asia/Kolkata");
        const dateKey = date.format("YYYY-MM-DD");
        const isHoliday = holidayCache.get(dateKey);

        const row = { date: dateKey, day: date.format("dddd"), isHoliday, users: [] };

        for (const u of users) {
            const records = attendanceMap.get(String(u._id)) || [];
            const record = records.find((r) => moment(r.date).tz("Asia/Kolkata").isSame(date, "day"));
            const { balance, extraLOP } = getLeaveFigures(u);

            const baseResponse = {
                userId: u._id,
                name: u.name,
                role: u.role,
                lop: extraLOP,
                leaveBalance: balance,
            };

            const joiningDate = joiningDateMap.get(String(u._id));
            if (joiningDate && date.isBefore(joiningDate, "day")) {
                row.users.push({
                    ...baseResponse,
                    punchIn: "",
                    punchOut: "",
                    totalHours: 0,
                    status: "Not Joined",
                    onTime: null,
                });
                continue;
            }

            if (isHoliday) {
                row.users.push({
                    ...baseResponse,
                    punchIn: "",
                    punchOut: "",
                    totalHours: 0,
                    status: "Holiday",
                    onTime: null,
                });
                continue;
            }

            if (record?.punchIn) {
                const punchIn = moment(record.punchIn).tz("Asia/Kolkata");
                const punchOut = record.punchOut ? moment(record.punchOut).tz("Asia/Kolkata") : null;

                let totalSec = 0;
                if (punchOut) {
                    totalSec =
                        record.totalHours != null
                            ? Math.max(0, Number(record.totalHours) || 0)
                            : Math.max(0, Math.floor((punchOut.valueOf() - punchIn.valueOf()) / 1000));
                } else if (dateKey === todayKey) {
                    totalSec = Math.max(0, Math.floor(nowIST.diff(punchIn, "seconds")));
                }

                let status = "Absent";
                if (totalSec >= SIX_HOURS) status = "Present";
                else if (totalSec >= FOUR_HOURS) status = "Half Day";

                const mins = punchIn.hours() * 60 + punchIn.minutes();

                row.users.push({
                    ...baseResponse,
                    punchIn: punchIn.toDate(),
                    punchOut: punchOut ? punchOut.toDate() : "",
                    totalHours: totalSec,
                    status,
                    onTime: mins <= ONTIME_THRESHOLD_MINUTES,
                });
            } else {
                row.users.push({
                    ...baseResponse,
                    punchIn: "",
                    punchOut: "",
                    totalHours: 0,
                    status: "Absent",
                    onTime: null,
                });
            }
        }

        result.push(row);
    }

    // Sandwich rule pass
    for (let d = 0; d < result.length; d++) {
        if (!result[d].isHoliday) continue;

        let prev = d - 1;
        while (prev >= 0 && result[prev].isHoliday) prev--;

        let next = d + 1;
        while (next < result.length && result[next].isHoliday) next++;

        if (prev < 0 || next >= result.length) continue;

        for (let u = 0; u < result[d].users.length; u++) {
            if (
                result[prev].users[u].status === "Absent" &&
                result[next].users[u].status === "Absent"
            ) {
                result[d].users[u].status = "Absent";
            }
        }
    }

    return { month: requestedMonth, year: requestedYear, totalDays, data: result };
};
