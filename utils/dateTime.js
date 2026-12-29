import moment from "moment-timezone";

export const IST_OFFSET = "+05:30";
export const IST_TIMEZONE = "Asia/Kolkata";

export const nowIST = () => moment().utcOffset(IST_OFFSET);

export const toIST = (value) => moment(value).utcOffset(IST_OFFSET);

export const startOfDayIST = (value) =>
    (value ? moment(value) : moment()).utcOffset(IST_OFFSET).startOf("day");

export const endOfDayIST = (value) =>
    (value ? moment(value) : moment()).utcOffset(IST_OFFSET).endOf("day");

export const formatDateKeyIST = (value) => toIST(value).format("YYYY-MM-DD");

/**
 * List every day (inclusive) between start and end as IST moment instances.
 *
 * @param {moment.MomentInput} start
 * @param {moment.MomentInput} end
 * @returns {moment.Moment[]}
 */
export const listDaysIST = (start, end) => {
    const days = [];
    const cur = startOfDayIST(start);
    const last = startOfDayIST(end);

    while (cur.isSameOrBefore(last, "day")) {
        days.push(cur.clone());
        cur.add(1, "day");
    }

    return days;
};
