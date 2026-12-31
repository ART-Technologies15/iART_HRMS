import moment from "moment";
import * as calendarRepo from "../../repositories/hrms/calendar.repository.js";

/**
 * Clean nonWorkingDays entries and upsert a calendar month.
 */
export const saveCalendarMonth = async ({ month, year, nonWorkingDays }) => {
    const cleanedDays = nonWorkingDays
        .filter((d) => d && typeof d.day === "number")
        .map((d) => ({
            day: d.day,
            reason: d.reason?.trim() || null,
        }));

    return calendarRepo.upsertMonth(month, year, cleanedDays);
};

export const getCalendarMonths = async ({ year, month } = {}) => {
    const query = {};
    if (year) query.year = year;
    if (month) query.month = month;

    return calendarRepo.findMonths(query);
};

export const deleteCalendarMonth = async (id) => calendarRepo.deleteById(id);

export const generateWeekendsForYear = async ({ year, reason = "Weekend" }) => {
    const result = [];

    for (let month = 1; month <= 12; month++) {
        const start = moment(`${year}-${month}-01`);
        const end = moment(start).endOf("month");

        const nonWorkingDays = [];
        while (start.isSameOrBefore(end)) {
            const dayOfWeek = start.day(); // 0 = Sun, 6 = Sat
            if (dayOfWeek === 0 || dayOfWeek === 6) {
                nonWorkingDays.push({
                    day: start.date(),
                    reason: `${reason} (${dayOfWeek === 0 ? "Sunday" : "Saturday"})`,
                });
            }
            start.add(1, "day");
        }

        result.push({ month, year, nonWorkingDays });
    }

    await calendarRepo.deleteByYear(year);
    await calendarRepo.insertMany(result);

    return result.length;
};
