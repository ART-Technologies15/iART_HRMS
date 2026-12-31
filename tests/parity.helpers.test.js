import { describe, it } from "node:test";
import assert from "node:assert/strict";
import moment from "moment-timezone";

import { updateMonthlySummary } from "../utils/updateMonthlySummary.js";
import { buildDashboardStats } from "../helpers/hrms/attendanceStats.js";
import { getProvisionMonths, isInProvisionPeriod } from "../helpers/hrms/leaveHelpers.js";
import { buildPaginationMeta, parsePageParams } from "../utils/pagination.js";
import { buildSearchRegex, parseJsonOrThrow, safeJsonParse } from "../utils/request.js";
import { formatDateKeyIST, nowIST, startOfDayIST, toIST } from "../utils/dateTime.js";
import { AppError } from "../utils/AppError.js";

// Exact reference implementations copied from git HEAD before refactor:
const oldUpdateMonthlySummary = (attendanceDoc, date) => {
    const m = moment(date).utcOffset("+05:30");
    const month = m.month() + 1;
    const year = m.year();

    const totalSeconds = attendanceDoc.records
        .filter(
            (r) =>
                moment(r.date).utcOffset("+05:30").month() + 1 === month &&
                moment(r.date).utcOffset("+05:30").year() === year
        )
        .reduce((sum, r) => sum + (r.totalHours || 0), 0);

    const summary = attendanceDoc.monthlySummary.find(
        (s) => s.month === month && s.year === year
    );
    if (summary) summary.totalHours = totalSeconds;
    else attendanceDoc.monthlySummary.push({ month, year, totalHours: totalSeconds });
};

const oldGetProvisionMonths = (joiningDate) => {
    const joining = moment(joiningDate).utcOffset("+05:30");
    const joiningDay = joining.date();
    let startMonth = joining.month() + 1;
    let startYear = joining.year();
    if (joiningDay > 15) {
        startMonth += 1;
        if (startMonth > 12) {
            startMonth = 1;
            startYear += 1;
        }
    }
    const months = [];
    let m = startMonth;
    let y = startYear;
    for (let i = 0; i < 3; i++) {
        months.push({ month: m, year: y });
        m += 1;
        if (m > 12) {
            m = 1;
            y += 1;
        }
    }
    return months;
};

describe("Date/time helper parity vs original inline moment logic", () => {
    it("matches IST conversion across UTC midnight boundary", () => {
        const samples = [
            "2026-01-01T00:00:00.000Z", // 05:30 AM IST same day
            "2026-01-31T18:30:00.000Z", // 2026-02-01 00:00 AM IST next month
            "2025-12-31T20:15:00.000Z", // 2026-01-01 01:45 AM IST next year
        ];
        for (const s of samples) {
            assert.equal(
                formatDateKeyIST(s),
                moment(s).utcOffset("+05:30").format("YYYY-MM-DD")
            );
            assert.equal(
                startOfDayIST(s).toISOString(),
                moment(s).utcOffset("+05:30").startOf("day").toISOString()
            );
            assert.equal(
                toIST(s).valueOf(),
                moment(s).utcOffset("+05:30").valueOf()
            );
        }
        assert.ok(nowIST().isValid());
    });

    it("updateMonthlySummary produces identical monthly totals as HEAD", () => {
        const records = [
            { date: new Date("2026-03-01T04:00:00Z"), totalHours: 28800 },
            { date: new Date("2026-03-15T18:45:00Z"), totalHours: 14400 }, // Mar 16 IST
            { date: new Date("2026-03-31T19:00:00Z"), totalHours: 21600 }, // Apr 1 IST
            { date: new Date("2026-04-02T05:00:00Z"), totalHours: 10000 },
            { date: new Date("2026-04-03T05:00:00Z"), totalHours: 0 },
        ];
        const docOld = { records: structuredClone(records), monthlySummary: [] };
        const docNew = { records: structuredClone(records), monthlySummary: [] };

        for (const d of ["2026-03-10T05:00:00Z", "2026-04-05T05:00:00Z", "2026-03-15T05:00:00Z"]) {
            oldUpdateMonthlySummary(docOld, d);
            updateMonthlySummary(docNew, d);
        }

        assert.deepEqual(docNew.monthlySummary, docOld.monthlySummary);
        assert.deepEqual(docNew.monthlySummary, [
            { month: 3, year: 2026, totalHours: 43200 },
            { month: 4, year: 2026, totalHours: 31600 },
        ]);
    });

    it("getProvisionMonths and isInProvisionPeriod match old cron logic exactly", () => {
        const dates = [
            "2026-01-15T06:00:00Z", // on 15th -> Jan, Feb, Mar
            "2026-01-16T06:00:00Z", // after 15th -> Feb, Mar, Apr
            "2025-11-20T06:00:00Z", // year rollover -> Dec 2025, Jan 2026, Feb 2026
            "2025-12-20T06:00:00Z", // after Dec 15 -> Jan, Feb, Mar 2026
        ];
        for (const d of dates) {
            const expected = oldGetProvisionMonths(d);
            assert.deepEqual(getProvisionMonths(d), expected);
            for (const p of expected) {
                assert.equal(isInProvisionPeriod(d, p.month, p.year), true);
            }
        }
        assert.equal(isInProvisionPeriod(null, 1, 2026), false);
    });

    it("buildDashboardStats computes exact onTime/late/hours deltas in IST", () => {
        const fixedNow = moment("2026-05-10T12:00:00+05:30").utcOffset("+05:30");
        const records = [
            // May (current month): 1 on-time (09:50 IST), 1 late (10:15 IST)
            {
                date: "2026-05-02T00:00:00+05:30",
                punchIn: "2026-05-02T09:50:00+05:30",
                punchOut: "2026-05-02T17:50:00+05:30",
            },
            {
                date: "2026-05-04T00:00:00+05:30",
                punchIn: "2026-05-04T10:15:00+05:30",
                punchOut: "2026-05-04T18:15:00+05:30",
            },
            // April (prev month): 2 on-time
            {
                date: "2026-04-02T00:00:00+05:30",
                punchIn: "2026-04-02T09:30:00+05:30",
                punchOut: "2026-04-02T13:30:00+05:30",
            },
            {
                date: "2026-04-03T00:00:00+05:30",
                punchIn: "2026-04-03T09:45:00+05:30",
                punchOut: "2026-04-03T13:45:00+05:30",
            },
        ];

        const stats = buildDashboardStats(records, fixedNow);
        assert.deepEqual(stats, {
            month: "May",
            previousMonth: "April",
            throughDay: 10,
            onTime: { percentage: "50.00%", change: -50 },
            late: { percentage: "50.00%", change: 50 },
            hours: {
                totalWorkingSeconds: 57600,
                previousWorkingSeconds: 28800,
                change: 100,
            },
        });
    });
});

describe("Shared pagination, regex, and JSON helpers", () => {
    it("parsePageParams and buildPaginationMeta handle defaults, caps, and flags", () => {
        assert.deepEqual(parsePageParams({}), { page: 1, limit: 10, skip: 0 });
        assert.deepEqual(parsePageParams({ page: "3", limit: "25" }), {
            page: 3,
            limit: 25,
            skip: 50,
        });
        assert.deepEqual(parsePageParams({ page: "-2", limit: "500" }, { maxLimit: 100 }), {
            page: 1,
            limit: 100,
            skip: 0,
        });
        assert.deepEqual(buildPaginationMeta(0, 1, 10), {
            total: 0,
            page: 1,
            limit: 10,
            totalPages: 0,
        });
        assert.deepEqual(buildPaginationMeta(0, 1, 10, { minTotalPages: 1 }), {
            total: 0,
            page: 1,
            limit: 10,
            totalPages: 1,
        });
        assert.deepEqual(buildPaginationMeta(25, 2, 10, { includeFlags: true }), {
            total: 25,
            page: 2,
            limit: 10,
            totalPages: 3,
            hasNextPage: true,
            hasPreviousPage: true,
        });
    });

    it("buildSearchRegex safely escapes special regex characters", () => {
        const rx = buildSearchRegex("c++ (dev) [1]");
        assert.equal(rx.test("Senior C++ (Dev) [1]"), true);
        assert.equal(rx.test("Senior c dev 1"), false);
    });

    it("parseJsonOrThrow and safeJsonParse behave cleanly", () => {
        assert.deepEqual(parseJsonOrThrow('{"a":1}', "Bad"), { a: 1 });
        assert.deepEqual(parseJsonOrThrow({ a: 2 }, "Bad"), { a: 2 });
        assert.throws(
            () => parseJsonOrThrow("{broken", "Invalid leaveInfo format"),
            (err) => err instanceof AppError && err.statusCode === 400 && err.message === "Invalid leaveInfo format"
        );
        assert.deepEqual(safeJsonParse("{broken", {}), {});
    });
});
