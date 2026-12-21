import React, { useCallback, useEffect, useRef, useState } from "react";
import { CalendarOff, Clock, RefreshCw, Users } from "lucide-react";
import { EmptyState, Panel } from "./DashboardUI";
import { getColleaguesAttendanceByDate } from "../api/attendaceApi";
import { getErrorMessage } from "../helper/apiError";
import Pagination from "../reusableComponents/Pagination";
import Input from "../reusableComponents/Input";
import Select from "../reusableComponents/Select";
import Button from "../reusableComponents/Button";
import Skeleton from "../reusableComponents/Skeleton";

const PAGE_LIMIT = 12;

const STATUS_OPTIONS = [
  { value: "", label: "All statuses" },
  { value: "Present", label: "Present" },
  { value: "Half Day", label: "Half Day" },
  { value: "Leave", label: "Leave" },
  { value: "Absent", label: "Absent" },
  { value: "Holiday", label: "Holiday" },
];

const STATUS_STYLES = {
  Present:
    "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-500/15 dark:text-emerald-300 dark:border-emerald-500/30",
  "Half Day":
    "bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-500/15 dark:text-amber-300 dark:border-amber-500/30",
  Leave:
    "bg-sky-50 text-sky-700 border-sky-200 dark:bg-sky-500/15 dark:text-sky-300 dark:border-sky-500/30",
  Absent:
    "bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-500/15 dark:text-rose-300 dark:border-rose-500/30",
  Holiday:
    "bg-violet-50 text-violet-700 border-violet-200 dark:bg-violet-500/15 dark:text-violet-300 dark:border-violet-500/30",
};

const AVATAR_PALETTE = [
  "bg-orange-100 text-orange-700 dark:bg-orange-500/20 dark:text-orange-300",
  "bg-blue-100 text-blue-700 dark:bg-blue-500/20 dark:text-blue-300",
  "bg-green-100 text-green-700 dark:bg-green-500/20 dark:text-green-300",
  "bg-purple-100 text-purple-700 dark:bg-purple-500/20 dark:text-purple-300",
  "bg-amber-100 text-amber-700 dark:bg-amber-500/20 dark:text-amber-300",
];

const getInitials = (name = "") =>
  String(name)
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join("") || "?";

const getAvatarClass = (id = "") => {
  let hash = 0;
  const str = String(id);
  for (let i = 0; i < str.length; i += 1) hash += str.charCodeAt(i);
  return AVATAR_PALETTE[hash % AVATAR_PALETTE.length];
};

const fmtDuration = (seconds = 0) => {
  const s = Math.max(0, Number(seconds) || 0);
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  return `${h}h ${m}m`;
};

const formatWorkingSummary = (totalHours, totalWorkingHours) => {
  const sec = Number(totalHours) || 0;
  const hrs = Number(totalWorkingHours);
  const durationText = fmtDuration(sec);
  if (Number.isFinite(hrs) && hrs > 0) {
    return `${durationText} (${hrs.toFixed(2)} hrs)`;
  }
  return durationText;
};

const todayLocalIso = () => new Date().toLocaleDateString("en-CA");

const ColleaguesAttendancePanel = ({ refreshTrigger }) => {
  const [date] = useState(todayLocalIso);
  const [searchInput, setSearchInput] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [page, setPage] = useState(1);

  const [rows, setRows] = useState([]);
  const [isHoliday, setIsHoliday] = useState(false);
  const [pagination, setPagination] = useState({
    total: 0,
    page: 1,
    limit: PAGE_LIMIT,
    totalPages: 1,
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const requestSeqRef = useRef(0);

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch((prev) => {
        const next = searchInput.trim();
        if (prev !== next) setPage(1);
        return next;
      });
    }, 350);
    return () => clearTimeout(timer);
  }, [searchInput]);

  const fetchAttendance = useCallback(async () => {
    const seq = ++requestSeqRef.current;
    setLoading(true);
    setError("");
    try {
      const res = await getColleaguesAttendanceByDate(date, {
        page,
        limit: PAGE_LIMIT,
        search: debouncedSearch,
        status: statusFilter,
      });
      if (seq !== requestSeqRef.current) return;

      const list = Array.isArray(res?.data) ? res.data : [];
      setRows(list);
      setIsHoliday(Boolean(res?.isHoliday));

      const p = res?.pagination || {};
      const total = Number(p.total ?? list.length) || 0;
      const currentPage = Number(p.page ?? page) || 1;
      const totalPages = Math.max(Number(p.totalPages ?? 1) || 1, 1);
      setPagination({
        total,
        page: currentPage,
        limit: Number(p.limit ?? PAGE_LIMIT) || PAGE_LIMIT,
        totalPages,
        hasPreviousPage: currentPage > 1,
        hasNextPage: currentPage < totalPages,
      });
    } catch (err) {
      if (seq !== requestSeqRef.current) return;
      setRows([]);
      setError(getErrorMessage(err) || "Failed to load colleagues' attendance.");
    } finally {
      if (seq === requestSeqRef.current) {
        setLoading(false);
      }
    }
  }, [date, page, debouncedSearch, statusFilter]);

  useEffect(() => {
    fetchAttendance();
  }, [fetchAttendance, refreshTrigger]);

  const handleStatusChange = (e) => {
    setStatusFilter(e?.target?.value ?? "");
    setPage(1);
  };

  const emptyMessage =
    debouncedSearch || statusFilter
      ? "No colleagues match the selected filters."
      : "No colleagues attendance records for this date.";

  return (
    <Panel
      id="colleagues-attendance"
      title="Colleagues' Attendance"
      subtitle={`Team attendance for ${date}`}
      count={pagination.total}
      action={
        <Button
          variant="secondary"
          size="sm"
          onClick={fetchAttendance}
          disabled={loading}
          className="inline-flex items-center gap-1.5"
        >
          <RefreshCw size={13} className={loading ? "animate-spin" : ""} />
          Refresh
        </Button>
      }
      bodyClassName="p-4 sm:p-5 space-y-4"
    >
      {/* Filters */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
        <div className="sm:col-span-1 lg:col-span-2">
          <Input
            type="text"
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            placeholder="Search by colleague name or role..."
            isCrossAble
            aria-label="Search colleagues"
          />
        </div>
        <Select
          options={STATUS_OPTIONS}
          value={statusFilter}
          onChange={handleStatusChange}
          searchOption={false}
          placeholder="All statuses"
          aria-label="Filter by status"
        />
      </div>

      {/* Holiday Notice */}
      {isHoliday && !error && (
        <div className="flex items-center gap-2 rounded-xl border border-sky-200 bg-sky-50 px-3.5 py-2.5 text-xs text-sky-800 dark:border-sky-500/30 dark:bg-sky-500/10 dark:text-sky-300">
          <CalendarOff size={15} className="shrink-0 text-sky-600 dark:text-sky-400" />
          <span>
            This date is marked as a non-working day / holiday for the team.
          </span>
        </div>
      )}

      {/* Body */}
      {error ? (
        <div className="flex flex-col items-center justify-center gap-3 rounded-xl border border-rose-200 bg-rose-50/70 px-4 py-8 text-center dark:border-rose-500/30 dark:bg-rose-500/10">
          <Users size={20} className="text-rose-500" />
          <p className="text-sm text-rose-700 dark:text-rose-300">{error}</p>
          <Button variant="secondary" size="sm" onClick={fetchAttendance}>
            <RefreshCw size={13} /> Retry
          </Button>
        </div>
      ) : loading ? (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: 6 }).map((_, idx) => (
            <div
              key={idx}
              className="space-y-3 rounded-xl border border-slate-200 bg-white p-3.5 dark:border-[#33333a] dark:bg-[#18181b]"
            >
              <div className="flex items-center justify-between gap-3">
                <div className="flex min-w-0 items-center gap-3">
                  <Skeleton className="h-10 w-10 shrink-0 rounded-full" />
                  <div className="space-y-1.5">
                    <Skeleton className="h-4 w-28" />
                    <Skeleton className="h-3 w-24" />
                  </div>
                </div>
                <Skeleton className="h-6 w-16 rounded-full" />
              </div>
              <div className="flex items-center justify-between border-t border-slate-100 pt-2.5 dark:border-[#33333a]">
                <Skeleton className="h-3 w-20" />
                <Skeleton className="h-3 w-24" />
              </div>
            </div>
          ))}
        </div>
      ) : rows.length === 0 ? (
        <EmptyState icon={Users} text={emptyMessage} />
      ) : (
        <div className="space-y-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {rows.map((person) => {
              const statusStyle =
                STATUS_STYLES[person.status] ||
                "bg-slate-100 text-slate-600 border-slate-200 dark:bg-zinc-800 dark:text-zinc-300 dark:border-zinc-700";

              return (
                <div
                  key={person.userId}
                  className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-3.5 shadow-xs transition hover:border-slate-300 dark:border-[#33333a] dark:bg-[#18181b] dark:hover:border-zinc-600"
                >
                  <div className="flex w-full items-center justify-between gap-3">
                    <div className="flex min-w-0 items-center gap-3">
                      <div
                        className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-xs font-semibold ${getAvatarClass(
                          person.userId
                        )}`}
                      >
                        {getInitials(person.name)}
                      </div>

                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-slate-900 dark:text-zinc-100">
                          {person.name || "—"}
                        </p>
                        <p className="truncate text-xs text-slate-500 dark:text-zinc-400">
                          {[
                            person.employeeId,
                            person.role
                              ? person.role.charAt(0).toUpperCase() +
                                person.role.slice(1)
                              : null,
                          ]
                            .filter(Boolean)
                            .join(" · ") || "—"}
                        </p>
                      </div>
                    </div>

                    <span
                      className={`shrink-0 rounded-full border px-2.5 py-0.5 text-xs font-medium ${statusStyle}`}
                    >
                      {person.status || "—"}
                    </span>
                  </div>

                  <div className="flex w-full items-center justify-between gap-2 border-t border-slate-100 pt-2.5 text-xs text-slate-500 dark:border-[#33333a] dark:text-zinc-400">
                    <span className="inline-flex items-center gap-1.5">
                      <Clock size={12} className="shrink-0" />
                      Working Hours
                    </span>
                    <span className="font-medium text-slate-700 dark:text-zinc-200">
                      {formatWorkingSummary(
                        person.totalHours,
                        person.totalWorkingHours
                      )}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>

          {pagination.total > 0 && (
            <Pagination
              pagination={pagination}
              onPageChange={(nextPage) => setPage(nextPage)}
            />
          )}
        </div>
      )}
    </Panel>
  );
};

export default ColleaguesAttendancePanel;
