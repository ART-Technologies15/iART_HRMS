import moment from "moment";

const IST = "+05:30";
const ONTIME_LIMIT_MINUTES = 600; // 10:20 AM IST

// true  = compare through today (today's punch-in counts)
// false = compare through yesterday (both months stop one day earlier)
const INCLUDE_TODAY = true;

// Seconds worked in one attendance record.
// ADJUST: use the field your records store. Falls back to punchOut - punchIn.
const recordSeconds = (r) => {
    if (typeof r.totalWorkingSeconds === "number") return r.totalWorkingSeconds;
    if (r.punchIn && r.punchOut) {
        return Math.max(0, (new Date(r.punchOut) - new Date(r.punchIn)) / 1000);
    }
    return 0; // still punched in, or no punch-out
};

// Stats for one month, only counting days 1..cutoffDay
const summarize = (records, month, year, cutoffDay) => {
    const inRange = records.filter((r) => {
        const d = moment(r.date).utcOffset(IST);
        return d.month() + 1 === month && d.year() === year && d.date() <= cutoffDay;
    });

    const withPunch = inRange.filter((r) => r.punchIn);
    const onTime = withPunch.filter((r) => {
        const t = moment(r.punchIn).utcOffset(IST); // IST, not the server's timezone
        return t.hours() * 60 + t.minutes() <= ONTIME_LIMIT_MINUTES;
    }).length;

    const total = withPunch.length;
    const onTimePct = total ? (onTime / total) * 100 : 0;

    return {
        total,
        onTimePct,
        latePct: total ? 100 - onTimePct : 0,
        seconds: inRange.reduce((sum, r) => sum + recordSeconds(r), 0),
    };
};

const pct = (n) => `${n.toFixed(2)}%`;
const round1 = (n) => Math.round(n * 10) / 10;
const relChange = (curr, prev) => (prev ? round1(((curr - prev) / prev) * 100) : 0);

// Pure function (no DB, no req/res): records + "now" -> dashboard numbers
export const buildDashboardStats = (records = [], nowIST = moment().utcOffset(IST)) => {
    const month = nowIST.month() + 1;
    const year = nowIST.year();

    const prev = nowIST.clone().startOf("month").subtract(1, "month");
    const prevMonth = prev.month() + 1;
    const prevYear = prev.year();

    // e.g. 31 Mar vs February: stop at Feb 28/29
    const todayDay = nowIST.date() - (INCLUDE_TODAY ? 0 : 1);
    const throughDay = Math.max(1, Math.min(todayDay, prev.daysInMonth()));

    const curr = summarize(records, month, year, throughDay);
    const last = summarize(records, prevMonth, prevYear, throughDay);

    return {
        month: nowIST.format("MMMM"),
        previousMonth: prev.format("MMMM"),
        throughDay,
        onTime: {
            percentage: pct(curr.onTimePct),
            change: round1(curr.onTimePct - last.onTimePct), // percentage points
        },
        late: {
            percentage: pct(curr.latePct),
            change: round1(curr.latePct - last.latePct),
        },
        hours: {
            totalWorkingSeconds: Math.round(curr.seconds),
            previousWorkingSeconds: Math.round(last.seconds),
            change: relChange(curr.seconds, last.seconds), // % change
        },
    };
};