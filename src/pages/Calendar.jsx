import React, { useCallback, useEffect, useState } from "react";
import Calendar from "../components/CalendarComponent";
import CalendarModal from "../components/CalendarModal";
import GenerateWeekendsModal from "../components/GenerateWeekendsModal";
import { getCalendar } from "../api/calendarApi";
import { useAuth } from "../context/AuthContext";
import UpcomingHolidaysCard from "../components/upcomingHolidaysCard";

const YearCalendar = () => {
  const { user } = useAuth();
  const isAdmin = user?.role === "admin";

  const currentYear = new Date().getFullYear();
  const [year, setYear] = useState(currentYear);
  const [calendarData, setCalendarData] = useState([]); // selected year, for the month grid
  const [upcomingData, setUpcomingData] = useState([]); // this year + next, for the sidebar
  const [selectedDate, setSelectedDate] = useState(null);
  const [showWeekendModal, setShowWeekendModal] = useState(false);
  const [loading, setLoading] = useState(false);

  /* ---------- Month grid (follows the year selector) ---------- */
  const fetchCalendarData = useCallback(async () => {
    setLoading(true);
    try {
      const res = await getCalendar({ year });
      if (res?.success) setCalendarData(res.data || []);
    } catch (err) {
      console.error("Failed to load calendar", err);
    } finally {
      setLoading(false);
    }
  }, [year]);

  /* ---------- Sidebar (always real upcoming holidays, incl. next year) ---------- */
  const fetchUpcoming = useCallback(async () => {
    try {
      const years = [currentYear];
      const responses = await Promise.all(
        years.map((y) => getCalendar({ year: y }))
      );
      setUpcomingData(
        responses.filter((r) => r?.success).flatMap((r) => r.data || [])
      );
    } catch (err) {
      console.error("Failed to load upcoming holidays", err);
      setUpcomingData([]);
    }
  }, [currentYear]);

  useEffect(() => {
    fetchCalendarData();
  }, [fetchCalendarData]);

  useEffect(() => {
    fetchUpcoming();
  }, [fetchUpcoming]);

  const months = Array.from({ length: 12 }, (_, i) => i + 1);

  return (
    <div className="text-slate-900 dark:text-slate-100">
      {/* Header */}
      <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <h2 className="text-xl font-semibold text-[#344B7A] sm:text-2xl dark:text-slate-100">
          Company Calendar
        </h2>

        <div className="flex gap-3">
          {/* Year Selector */}
          <select
            className="w-full rounded-lg border border-slate-300 bg-white px-4 py-2 text-[#344B7A] sm:w-auto dark:border-slate-600 dark:bg-slate-800 dark:text-slate-100"
            value={year}
            onChange={(e) => setYear(Number(e.target.value))}
          >
            {Array.from({ length: 7 }, (_, i) => currentYear - 1 + i).map(
              (yr) => (
                <option key={yr} value={yr}>
                  {yr}
                </option>
              )
            )}
          </select>

          {/* Admin Only Generate Weekends Button */}
          {/* {isAdmin && (
            <button
              onClick={() => setShowWeekendModal(true)}
              className="px-4 py-2 bg-[#4A6CF7] text-white rounded-lg hover:bg-[#395bdc]"
            >
              Generate Weekends
            </button>
          )} */}
        </div>
      </div>

      {loading && (
        <p className="mb-3 text-center text-sm text-[#7D8FB3] dark:text-slate-400">
          Loading calendar...
        </p>
      )}

      {/* Calendar grid + sidebar */}
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-4">
        {/* LEFT: 12 months */}
        <div
          className={`xl:col-span-3 transition-opacity ${loading ? "opacity-60" : "opacity-100"
            }`}
        >
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3">
            {months.map((month) => {
              const entry = calendarData.find((c) => c.month === month);
              const nonWorking = entry ? entry.nonWorkingDays : [];

              return (
                <Calendar
                  key={month}
                  month={month}
                  year={year}
                  nonWorkingDays={nonWorking}
                  isAdmin={isAdmin}
                  onDayClick={(date) =>
                    isAdmin && setSelectedDate({ year, month, date })
                  }
                />
              );
            })}
          </div>
        </div>

        {/* RIGHT: upcoming holidays (sticks on large screens) */}
        <aside className="xl:col-span-1 xl:sticky xl:top-6 xl:self-start">
          <UpcomingHolidaysCard
            calendarData={calendarData}
            standalone
            title={year === currentYear ? "Upcoming holidays" : `Holidays in ${year}`}
            emptyText={
              year < currentYear ? `No upcoming holidays in ${year}` : "No upcoming holidays"
            }
          />
        </aside>
      </div>

      {/* Date Edit Modal */}
      {selectedDate && (
        <CalendarModal
          dateInfo={selectedDate}
          onClose={(updated) => {
            setSelectedDate(null);
            if (updated) {
              fetchCalendarData();
              fetchUpcoming();
            }
          }}
          calendarData={calendarData}
        />
      )}

      {/* Generate Weekends Modal */}
      {showWeekendModal && (
        <GenerateWeekendsModal
          year={year}
          onClose={() => setShowWeekendModal(false)}
          onSuccess={() => {
            fetchCalendarData();
            fetchUpcoming();
          }}
        />
      )}
    </div>
  );
};

export default YearCalendar;