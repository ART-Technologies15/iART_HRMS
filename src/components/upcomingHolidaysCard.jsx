import React, { useMemo } from "react";
import moment from "moment";

/**
 * Props
 *  - calendarData: array of { year, month, nonWorkingDays: [{ day, reason }] }
 *  - standalone:   false (default) -> flat list, for use inside an existing panel (Dashboard)
 *                  true            -> renders its own card with a title (Calendar page sidebar)
 */
const UpcomingHolidaysCard = ({
  calendarData = [],
  standalone = false,
  title = "Upcoming holidays",
  emptyText = "No upcoming holidays",
}) => {
  const holidays = useMemo(() => {
    const today = moment().startOf("day");
    const list = [];

    calendarData.forEach((entry) => {
      (entry.nonWorkingDays || []).forEach((d) => {
        const date = moment(
          `${entry.year}-${entry.month}-${d.day}`,
          "YYYY-M-D",
          true
        ).startOf("day");

        if (!date.isValid()) return;

        // Exclude weekends
        const dow = date.day();
        if (dow === 0 || dow === 6) return;

        // Exclude past dates
        if (date.isBefore(today, "day")) return;

        list.push({
          date,
          diff: date.diff(today, "days"),
          reason: d.reason,
        });
      });
    });

    return list.sort((a, b) => a.date.valueOf() - b.date.valueOf());
  }, [calendarData]);

  /* Dark-mode classes are only applied in standalone mode, so the Dashboard
     (which has no dark theme) is never affected. */
  const wrapperCls = standalone
    ? "w-full rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5 dark:border-slate-700 dark:bg-slate-800"
    : "w-full";
  const rowBorder = standalone
    ? "border-gray-100 dark:border-slate-700"
    : "border-gray-100";
  const reasonCls = standalone
    ? "text-gray-800 dark:text-slate-100"
    : "text-gray-800";
  const subCls = standalone
    ? "text-gray-400 dark:text-slate-400"
    : "text-gray-400";
  const dateBoxCls = standalone
    ? "bg-blue-50 dark:bg-slate-700"
    : "bg-blue-50";
  const listHeight = standalone
    ? "max-h-80 xl:max-h-[calc(100vh-16rem)]"
    : "max-h-72 sm:max-h-80";

  return (
    <div className={wrapperCls}>
      {/* Header */}
      <div
        className={`mb-3 flex items-center gap-2 ${standalone ? "justify-between" : "justify-end"
          }`}
      >
        {standalone && (
          <h3 className="flex items-center gap-2 text-sm font-semibold text-slate-800 dark:text-slate-100">
            <span className="text-base">🗓</span>
            Upcoming holidays
          </h3>
        )}

        <span className="rounded-full bg-blue-50 px-3 py-0.5 text-xs font-medium text-blue-600">
          {holidays.length} remaining
        </span>
      </div>

      {holidays.length === 0 ? (
        <div className="flex flex-col items-center gap-2 py-8 text-sm text-gray-400">
          <span className="text-2xl">📭</span>
          No upcoming holidays
        </div>
      ) : (
        <div className={`${listHeight} space-y-2 overflow-y-auto pr-1`}>
          {holidays.map((h, idx) => {
            const { diff } = h;
            const soon = diff <= 14;

            const badgeLabel =
              diff === 0
                ? "Today"
                : diff === 1
                  ? "Tomorrow"
                  : soon
                    ? `In ${diff} days`
                    : h.date.format("MMM YYYY");

            const badgeCls = soon
              ? "bg-amber-50 text-amber-700"
              : "bg-gray-100 text-gray-500";

            return (
              <div
                key={`${h.date.format("YYYY-MM-DD")}-${idx}`}
                className={`flex items-center gap-2.5 rounded-lg border px-2.5 py-2 sm:gap-3 sm:px-3 sm:py-2.5 ${rowBorder}`}
              >
                <div
                  className={`flex h-9 w-9 shrink-0 flex-col items-center justify-center rounded-lg sm:h-10 sm:w-10 ${dateBoxCls}`}
                >
                  <span className="text-sm font-medium leading-none text-blue-600">
                    {h.date.format("DD")}
                  </span>
                  <span className="text-[10px] leading-snug text-blue-500">
                    {h.date.format("MMM")}
                  </span>
                </div>

                <div className="min-w-0 flex-1">
                  <p
                    className={`truncate text-sm font-medium ${reasonCls}`}
                    title={h.reason}
                  >
                    {h.reason}
                  </p>
                  <p className={`mt-0.5 truncate text-xs ${subCls}`}>
                    {h.date.format("ddd, DD MMM YYYY")}
                  </p>
                </div>

                <span
                  className={`shrink-0 whitespace-nowrap rounded-full px-2 py-0.5 text-[11px] sm:text-xs ${badgeCls}`}
                >
                  {badgeLabel}
                </span>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};

export default UpcomingHolidaysCard;