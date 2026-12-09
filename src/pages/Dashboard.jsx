import React, { useCallback, useEffect, useState } from "react";
import {
  AlarmClock,
  Bell,
  CalendarDays,
  CheckCircle2,
  Clock,
  RefreshCw,
} from "lucide-react";
import AttendanceCard from "../components/AttendanceCard";
import UpcomingHolidaysCard from "../components/upcomingHolidaysCard";
import {
  AnnouncementItem,
  BirthdayItem,
  EmptyState,
  Panel,
  StatCard,
  getGreeting,
} from "../components/DashboardUI";
import {
  getMonthlyWorkingHoursAPI,
  getPunctualityAPI,
} from "../api/attendaceApi";
import { getActiveNotifications } from "../api/notificationApi";
import { getCalendar } from "../api/calendarApi";
import { useAuth } from "../context/AuthContext";

const formatSeconds = (sec = 0) => {
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  return `${h}h ${m}m`;
};

const calcChange = (current, prev) => {
  if (!prev) return 0;
  return ((current - prev) / prev) * 100;
};

const Dashboard = () => {
  const { user } = useAuth();
  const userId = user?._id;

  const [refresh, setRefresh] = useState(false);
  const refreshDashboard = () => setRefresh((prev) => !prev);

  const [stats, setStats] = useState({
    onTime: { value: "0%", change: 0 },
    late: { value: "0%", change: 0 },
    hours: { value: "0h 0m", change: 0 },
  });
  const [statsLoading, setStatsLoading] = useState(true);
  const [statsError, setStatsError] = useState(false);

  const [months, setMonths] = useState({ current: "", previous: "" });
  const [notifications, setNotifications] = useState([]);
  const [birthdays, setBirthdays] = useState([]);
  const [calendarData, setCalendarData] = useState([]);

  /* ── Stats (punctuality + working hours) ── */
  const loadStats = useCallback(async () => {
    if (!userId) return;

    const now = new Date();
    const currMonth = now.getMonth() + 1;
    const currYear = now.getFullYear();
    const prevMonth = currMonth === 1 ? 12 : currMonth - 1;
    const prevYear = currMonth === 1 ? currYear - 1 : currYear;

    setMonths({
      current: new Date(currYear, currMonth - 1).toLocaleString("en-IN", {
        month: "long",
      }),
      previous: new Date(prevYear, prevMonth - 1).toLocaleString("en-IN", {
        month: "long",
      }),
    });

    setStatsLoading(true);
    setStatsError(false);

    try {
      const [punctuality, currHours, prevHours] = await Promise.all([
        getPunctualityAPI(userId, currMonth, currYear),
        getMonthlyWorkingHoursAPI(userId, currMonth, currYear),
        getMonthlyWorkingHoursAPI(userId, prevMonth, prevYear),
      ]);

      const p = punctuality.data;
      const currSec = currHours.data.totalWorkingSeconds || 0;
      const prevSec = prevHours.data.totalWorkingSeconds || 0;

      setStats({
        onTime: {
          value: p.onTime.percentage,
          change: parseFloat(p.onTime.change) || 0,
        },
        late: {
          value: p.late.percentage,
          change: parseFloat(p.late.change) || 0,
        },
        hours: {
          value: formatSeconds(currSec),
          change: calcChange(currSec, prevSec),
        },
      });
    } catch (err) {
      console.error("Failed to load dashboard stats", err);
      setStatsError(true);
    } finally {
      setStatsLoading(false);
    }
  }, [userId]);

  /* ── Announcements + birthdays ── */
  const loadNotifications = useCallback(async () => {
    try {
      const res = await getActiveNotifications();
      if (res?.success) {
        setNotifications(res.notifications || []);
        setBirthdays(res.birthdays || []);
      }
    } catch (err) {
      console.error("Failed to fetch notifications", err);
    }
  }, []);

  /* ── Holidays ── */
  const loadHolidays = useCallback(async () => {
    try {
      // Fetch this year and next, so holidays after 31 Dec (e.g. in January) still show up
      const year = new Date().getFullYear();
      const responses = await Promise.all(
        [year].map((y) => getCalendar({ year: y }))
      );
      setCalendarData(
        responses.filter((r) => r?.success).flatMap((r) => r.data || [])
      );
    } catch {
      setCalendarData([]);
    }
  }, []);

  useEffect(() => {
    loadNotifications();
    loadHolidays();
  }, [loadNotifications, loadHolidays]);

  useEffect(() => {
    loadStats();
  }, [loadStats, refresh]);
  
  useEffect(() => {
    window.addEventListener("announcements:refresh", loadNotifications);
    return () =>
      window.removeEventListener("announcements:refresh", loadNotifications);
  }, [loadNotifications]);

  const hasCompletedKYC = () =>
    user?.pan &&
    user?.panFile &&
    user?.aadhaar &&
    user?.aadhaarFile &&
    user?.bankDetails?.bankName &&
    user?.bankDetails?.accountNumber &&
    user?.bankDetails?.ifsc &&
    user?.bankDetails?.passbookFile;

  const firstName = user?.name?.split(" ")[0];
  const todayLabel = new Date().toLocaleDateString("en-IN", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  });

  return (
    <div className="min-h-screen bg-slate-50">
      <div className="mx-auto max-w-9xl space-y-6">
        {/* ── Header ── */}
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
            {getGreeting()}
            {firstName ? `, ${firstName}` : ""}
          </h1>
        </div>

        {/* ── Row 1: Attendance (primary action) + Holidays ── */}
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
          <Panel
            title="Today's Attendance"
            subtitle="Punch in and out, and track your hours live"
            className="lg:col-span-2"
          >
            <AttendanceCard
              onPunchOut={refreshDashboard}
              hasCompletedKYC={hasCompletedKYC}
            />
          </Panel>

          <Panel
            title="Upcoming Holidays"
            subtitle="Plan your time off"
            className="lg:col-span-1"
          >
            <UpcomingHolidaysCard calendarData={calendarData} />
          </Panel>
        </div>

        {/* ── Row 2: Monthly stats ── */}
        <div>
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-sm font-semibold text-slate-800">
              {months.current ? `${months.current} at a glance` : "This month"}
            </h2>

            {statsError && (
              <button
                type="button"
                onClick={loadStats}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-rose-200 bg-rose-50 px-3 py-1.5 text-xs font-medium text-rose-700 hover:bg-rose-100"
              >
                <RefreshCw size={12} /> Couldn't load stats. Retry
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <StatCard
              icon={CheckCircle2}
              tone="green"
              label="On-time arrivals"
              value={stats.onTime.value}
              change={stats.onTime.change}
              compareLabel={`vs ${months.previous}`}
              loading={statsLoading}
            />
            <StatCard
              icon={AlarmClock}
              tone="red"
              label="Late arrivals"
              value={stats.late.value}
              change={stats.late.change}
              inverse
              compareLabel={`vs ${months.previous}`}
              loading={statsLoading}
            />
            <StatCard
              icon={Clock}
              tone="blue"
              label="Total working hours"
              value={stats.hours.value}
              change={stats.hours.change}
              compareLabel={`vs ${months.previous}`}
              loading={statsLoading}
            />
          </div>
        </div>

        {/* ── Row 3: Announcements + Birthdays ── */}
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
          <Panel
            id="announcements"
            title="Announcements"
            subtitle="Company updates and important notices"
            count={notifications.length}
            className="lg:col-span-2"
          >
            {notifications.length > 0 ? (
              <ul className="max-h-96 space-y-3 overflow-y-auto pr-1">
                {notifications.map((n) => (
                  <AnnouncementItem key={n._id} notification={n} />
                ))}
              </ul>
            ) : (
              <EmptyState icon={Bell} text="No announcements right now" />
            )}
          </Panel>

          <Panel
            title="Birthdays today"
            subtitle="Take a moment to wish them well"
            count={birthdays.length}
            className="lg:col-span-1"
          >
            {birthdays.length > 0 ? (
              <ul className="max-h-96 space-y-1 overflow-y-auto">
                {birthdays.map((person) => (
                  <BirthdayItem key={person._id} person={person} />
                ))}
              </ul>
            ) : (
              <EmptyState icon={CalendarDays} text="No birthdays today" />
            )}
          </Panel>
        </div>
      </div>
    </div>
  );
};

export default Dashboard;