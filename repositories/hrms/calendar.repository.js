import CalendarDay from "../../models/hrms/Calendar.js";

/**
 * Pure data-access methods for the CalendarDay collection.
 */

export const upsertMonth = (month, year, nonWorkingDays) =>
    CalendarDay.findOneAndUpdate(
        { month, year },
        { month, year, nonWorkingDays },
        { new: true, upsert: true }
    );

export const findMonths = (query = {}, sort = { year: 1, month: 1 }) =>
    CalendarDay.find(query).sort(sort);

export const findOne = (filter, { lean = false } = {}) => {
    const query = CalendarDay.findOne(filter);
    return lean ? query.lean() : query;
};

export const findByFilter = (filter, { lean = false } = {}) => {
    const query = CalendarDay.find(filter);
    return lean ? query.lean() : query;
};

export const deleteById = (id) => CalendarDay.findByIdAndDelete(id);

export const deleteByYear = (year) => CalendarDay.deleteMany({ year });

export const insertMany = (docs) => CalendarDay.insertMany(docs);
