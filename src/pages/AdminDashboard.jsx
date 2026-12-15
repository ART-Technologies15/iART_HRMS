import React, { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { toast } from "react-toastify";
import {
  ArrowRight,
  Bell,
  CalendarDays,
  CalendarOff,
  CheckCircle2,
  Hourglass,
  RefreshCw,
  UserCheck,
} from "lucide-react";
import CustomTable from "../components/CustomTable";
import {
  AnnouncementItem,
  BirthdayItem,
  EmptyState,
  Panel,
  StatCard,
  getGreeting,
} from "../components/DashboardUI";
import { useAuth } from "../context/AuthContext";
import UpcomingHolidaysCard from "../components/upcomingHolidaysCard";
import { getActiveNotifications } from "../api/notificationApi";
import { getCalendar } from "../api/calendarApi";
import { getLeavesForAdmin as getLeavesForAdminAPI } from "../api/leaveApi";
import { getAdminAttendanceByDate as getAttendanceByDateForAdminAPI } from "../api/attendaceApi";
import FeedbackButton from "../components/FeedbackComponents/FeedbackButton";
import FeedbackList from "../components/FeedbackComponents/FeedbackList";
import Button from "../reusableComponents/Button";

/* ───────────────────────── Helpers ───────────────────────── */

const fmtClock = (d) => {
  if (!d) return "-";
  const date = typeof d === "string" || typeof d === "number" ? new Date(d) : d;
  const hh = String(date.getHours()).padStart(2, "0");
  const mm = String(date.getMinutes()).padStart(2, "0");
  return `${hh}:${mm}`;
};

const fmtDuration = (sec = 0) => {
  const s = Math.max(0, Number(sec) || 0);
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const remS = s % 60;
  return `${h}h ${m}m${s >= 3600 ? "" : ` ${remS}s`}`;
};

const fmtDateDDMMM = (iso) =>
  new Date(iso).toLocaleDateString("en-GB", { day: "2-digit", month: "short" });

const rangeFromLeaveDays = (leaveDays = []) => {
  if (!leaveDays.length) return "-";
  const sorted = [...leaveDays].sort(
    (a, b) => new Date(a.date) - new Date(b.date)
  );
  const first = sorted[0];
  const last = sorted[sorted.length - 1];
  return first.date === last.date
    ? `${fmtDateDDMMM(first.date)} (${first.type === "half" ? "Half" : "Full"})`
    : `${fmtDateDDMMM(first.date)} → ${fmtDateDDMMM(last.date)}`;
};

const chip = (text, color) => (
  <span
    className={`whitespace-nowrap rounded-full px-2 py-1 text-xs font-medium ${color}`}
  >
    {text}
  </span>
);

const attendanceStatusChip = (text) => {
  const t = String(text || "").toLowerCase();
  if (t.includes("half")) return chip(text, "bg-amber-100 text-amber-700");
  if (t.includes("present")) return chip(text, "bg-green-100 text-green-700");
  if (t.includes("absent")) return chip(text, "bg-rose-100 text-rose-700");
  if (t.includes("leave")) return chip(text, "bg-sky-100 text-sky-700");
  return chip(text || "-", "bg-gray-100 text-gray-600");
};

const ViewAllButton = ({ onClick }) => (
  <button
    type="button"
    onClick={onClick}
    className="inline-flex shrink-0 cursor-pointer items-center gap-1 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-600 transition hover:bg-slate-50"
  >
    View all <ArrowRight size={12} />
  </button>
);

const TableSkeleton = () => (
  <div className="animate-pulse space-y-3 py-1">
    {Array.from({ length: 5 }).map((_, i) => (
      <div key={i} className="h-8 rounded bg-slate-100" />
    ))}
  </div>
);

/* ───────────────────────── Admin Dashboard ───────────────────────── */

const AdminDashboard = () => {
  const navigate = useNavigate();
  const { user } = useAuth();
  const isAdmin = user?.role === "admin";

  const [loading, setLoading] = useState(true);
  const [lastUpdated, setLastUpdated] = useState(null);

  const [attendanceRows, setAttendanceRows] = useState([]);
  const [todayLeaves, setTodayLeaves] = useState([]);
  const [pendingLeavesCount, setPendingLeavesCount] = useState(0);

  const [notifications, setNotifications] = useState([]);
  const [birthdays, setBirthdays] = useState([]);
  const [calendarData, setCalendarData] = useState([]);

  /* ---------- Announcements + birthdays ---------- */
  useEffect(() => {
    const fetchNotifications = async () => {
      try {
        const res = await getActiveNotifications();
        if (res?.success) {
          setNotifications(res.notifications || []);
          setBirthdays(res.birthdays || []);
        }
      } catch (err) {
        console.error("Failed to fetch notifications", err);
      }
    };
    fetchNotifications();
  }, []);

  /* ---------- Upcoming holidays (this year + next, so January shows in December) ---------- */
  useEffect(() => {
    const loadHolidays = async () => {
      try {
        const year = new Date().getFullYear();
        const responses = await Promise.all(
          [year].map((y) => getCalendar({ year: y }))
        );
        setCalendarData(
          responses.filter((r) => r?.success).flatMap((r) => r.data || [])
        );
      } catch (err) {
        console.error("Failed to fetch holidays", err);
        setCalendarData([]);
      }
    };
    loadHolidays();
  }, []);

  /* ---------- Today's attendance + leaves (all requests in parallel) ---------- */
  const loadDashboard = useCallback(async () => {
    if (!isAdmin) return;
    setLoading(true);

    // Local date (YYYY-MM-DD). toISOString() would give the UTC date,
    // which is still "yesterday" in India between 12:00 AM and 5:30 AM.
    const todayISO = new Date().toLocaleDateString("en-CA");

    const [attResult, allLeavesResult, todayLeavesResult] =
      await Promise.allSettled([
        getAttendanceByDateForAdminAPI(todayISO),
        getLeavesForAdminAPI(),
        getLeavesForAdminAPI({ date: todayISO }),
      ]);

    const valueOf = (r) => (r.status === "fulfilled" ? r.value : null);
    const attRes = valueOf(attResult);
    const allLeavesRes = valueOf(allLeavesResult);
    const todayLeavesRes = valueOf(todayLeavesResult);

    const myId = String(user?._id);

    // Attendance
    if (attRes?.success) {
      const rows = (attRes.data || []).filter(
        (r) => String(r.userId) !== myId && r.name?.toLowerCase() !== "admin"
      );
      setAttendanceRows(rows);
    } else {
      setAttendanceRows([]);
      toast.error(attRes?.message || "Failed to fetch attendance");
    }

    // Pending leave count (all time)
    if (allLeavesRes) {
      const all = allLeavesRes?.data?.leaves || allLeavesRes?.leaves || [];
      setPendingLeavesCount(all.filter((l) => l.status === "pending").length);
    }

    // Today's leaves
    if (todayLeavesRes?.success) {
      const all = todayLeavesRes?.data?.leaves || todayLeavesRes?.leaves || [];
      setTodayLeaves(
        all.filter(
          (l) => l.userId?._id !== user?._id && l.userId?.role !== "admin"
        )
      );
    } else {
      setTodayLeaves([]);
      toast.error(todayLeavesRes?.message || "Failed to fetch leaves");
    }

    setLastUpdated(new Date());
    setLoading(false);
  }, [isAdmin, user?._id]);

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard]);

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

  useEffect(() => {
    loadNotifications();
    window.addEventListener("announcements:refresh", loadNotifications);
    return () =>
      window.removeEventListener("announcements:refresh", loadNotifications);
  }, [loadNotifications]);

  /* ---------- Derived stats ---------- */
  const stats = useMemo(() => {
    const present = attendanceRows.filter((r) => r.punchIn);
    const onTime = present.filter((r) => r.onTime === true);

    return {
      onTimePct: present.length
        ? Math.round((onTime.length / present.length) * 100)
        : 0,
      onTimeCount: onTime.length,
      present: present.length,
      total: attendanceRows.length,
      onLeave: todayLeaves.filter((l) => l.status === "approved").length,
    };
  }, [attendanceRows, todayLeaves]);

  /* ---------- Table data & columns ---------- */
  const attendanceTableData = useMemo(
    () =>
      attendanceRows.map((r) => ({
        name: r.name,
        punchIn: r.punchIn ? new Date(r.punchIn) : null,
        punchOut: r.punchOut ? new Date(r.punchOut) : null,
        totalHours: r.totalHours || 0,
        status:
          r.status === "Half Day"
            ? "Present (Half Day)"
            : r.status === "Present"
              ? "Present (Full Day)"
              : r.status,
        onTime: r.onTime, // boolean | null
      })),
    [attendanceRows]
  );

  const attendanceColumns = useMemo(
    () => [
      { label: "Name", accessor: "name" },
      {
        label: "Time In",
        accessor: "punchIn",
        render: (value, row) => (
          <div className="flex items-center gap-2 whitespace-nowrap">
            <span
              className={`h-2.5 w-2.5 rounded-full ${row.onTime === null
                ? "bg-gray-400"
                : row.onTime
                  ? "bg-green-500"
                  : "bg-orange-500"
                }`}
            />
            {fmtClock(value)}
          </div>
        ),
      },
      { label: "Time Out", accessor: "punchOut", render: (v) => fmtClock(v) },
      {
        label: "Working Hours",
        accessor: "totalHours",
        render: (v) => (
          <span className="whitespace-nowrap">{fmtDuration(v)}</span>
        ),
      },
      {
        label: "Status",
        accessor: "status",
        render: (v) => attendanceStatusChip(v),
      },
    ],
    []
  );

  const leavesColumns = useMemo(
    () => [
      {
        label: "Employee",
        accessor: "userId.name",
        render: (_, row) => (
          <span className="font-medium">{row?.userId?.name ?? "-"}</span>
        ),
      },
      {
        label: "Dates",
        accessor: "leaveDays",
        render: (value) => (
          <div className="whitespace-nowrap text-sm leading-5">
            {rangeFromLeaveDays(value)}
          </div>
        ),
      },
      {
        label: "Reason",
        accessor: "reason",
        render: (value) => (
          <span className="text-sm text-gray-700">{value ?? "-"}</span>
        ),
      },
      {
        label: "Status",
        accessor: "status",
        render: (value) => {
          if (value === "approved")
            return chip("Approved", "bg-green-100 text-green-700");
          if (value === "pending")
            return chip("Pending", "bg-amber-100 text-amber-700");
          if (value === "rejected")
            return chip("Rejected", "bg-rose-100 text-rose-700");
          if (value === "cancelled")
            return chip("Cancelled", "bg-gray-100 text-gray-600");
          return "-";
        },
      },
    ],
    []
  );

  /* ---------- Guard ---------- */
  if (!isAdmin) {
    return (
      <div className="p-6">
        <h2 className="text-xl font-semibold text-gray-700">
          Not authorized. Admins only.
        </h2>
      </div>
    );
  }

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
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
              {getGreeting()}
              {firstName ? `, ${firstName}` : ""}
            </h1>
            <p className="mt-1 text-sm text-slate-500">
              {todayLabel} · Here's how your team is doing today
            </p>
          </div>

          <div className="flex items-center gap-3">
            {lastUpdated && (
              <span className="text-xs text-slate-400">
                Updated{" "}
                {lastUpdated.toLocaleTimeString("en-IN", {
                  hour: "2-digit",
                  minute: "2-digit",
                })}
              </span>
            )}
            <button
              type="button"
              onClick={loadDashboard}
              disabled={loading}
              className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-medium text-slate-600 shadow-sm transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-60"
            >
              <RefreshCw size={14} className={loading ? "animate-spin" : ""} />
              Refresh
            </button>
          </div>
        </div>

        {/* ── Today at a glance ── */}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <StatCard
            icon={CheckCircle2}
            tone="green"
            label="On-time arrivals"
            value={`${stats.onTimePct}%`}
            hint={`${stats.onTimeCount} of ${stats.present} present arrived on time`}
            loading={loading}
          />
          <StatCard
            icon={UserCheck}
            tone="blue"
            label="Present today"
            value={`${stats.present} / ${stats.total}`}
            hint={`${Math.max(stats.total - stats.present, 0)} not punched in yet`}
            loading={loading}
          />
          <StatCard
            icon={CalendarOff}
            tone="purple"
            label="On leave today"
            value={stats.onLeave}
            hint="Approved leaves for today"
            loading={loading}
          />
          <StatCard
            icon={Hourglass}
            tone="amber"
            label="Pending leave requests"
            value={pendingLeavesCount}
            hint={
              pendingLeavesCount > 0
                ? "Needs your review. Tap to open"
                : "All caught up"
            }
            onClick={() => navigate("/leave")}
            loading={loading}
          />
        </div>

        {/* ── Today's attendance + leaves ── */}
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          <Panel
            title="Today's Attendance"
            subtitle="Green dot = on time, orange = late"
            count={attendanceRows.length}
            action={
              <ViewAllButton onClick={() => navigate("/today-attendance")} />
            }
            className="min-w-0"
            bodyClassName="p-3 sm:p-4"
          >
            {loading ? (
              <TableSkeleton />
            ) : (
              <div className="overflow-x-auto">
                <CustomTable
                  columns={attendanceColumns}
                  data={attendanceTableData}
                  rowsPerPageOptions={[7, 10, 20]}
                  defaultRowsPerPage={7}
                />
              </div>
            )}
          </Panel>

          <Panel
            title="Today's Leaves"
            subtitle="Everyone with a leave request for today"
            count={todayLeaves.length}
            action={<ViewAllButton onClick={() => navigate("/leave")} />}
            className="min-w-0"
            bodyClassName="p-3 sm:p-4"
          >
            {loading ? (
              <TableSkeleton />
            ) : (
              <div className="overflow-x-auto">
                <CustomTable
                  columns={leavesColumns}
                  data={todayLeaves}
                  rowsPerPageOptions={[7, 10, 20]}
                  defaultRowsPerPage={7}
                />
              </div>
            )}
          </Panel>
        </div>

        {/* ── Announcements + birthdays ── */}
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

          <div className="min-w-0 space-y-6 lg:col-span-1">
            <Panel
              title="Upcoming Holidays"
              subtitle="Plan ahead for time off"
            >
              <UpcomingHolidaysCard calendarData={calendarData} />
            </Panel>

            <Panel
              title="Birthdays today"
              subtitle="Take a moment to wish them well"
              count={birthdays.length}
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

        {/* ── Suggestions / Feedback ── */}
        <Panel
          id="feedback"
          title="Suggestions & Feedback"
          subtitle="Share ideas anonymously and react to others"
          action={
            <div>
              <Button
                variant="secondary"
                size="sm"
                className="mr-2 !bg-slate-100 !text-slate-700 hover:!bg-slate-200 dark:!bg-zinc-800 dark:!text-zinc-200 dark:hover:!bg-zinc-700 transition-colors"
                onClick={() => navigate("/feedback")}
              >
                View all suggestions
              </Button>
              <FeedbackButton size="sm" label="Add suggestion" variant="primary" />
            </div>
          }
        >
          <FeedbackList variant="compact" limit={4} showPagination={false} />
        </Panel>
      </div>
    </div>
  );
};

export default AdminDashboard;