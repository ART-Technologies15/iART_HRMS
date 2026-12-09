import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Menu, X, ShieldCheck, User, Bell } from "lucide-react";
import { useLocation, useNavigate } from "react-router-dom";
import iArtLogo from "../assets/logoiart.svg";
import ThemeToggle from "./ThemeToggle";
import { getActiveNotifications } from "../api/notificationApi";

const roleStyles = {
  admin: "bg-red-100 text-red-700",
  hr: "bg-violet-100 text-violet-700",
  employee: "bg-blue-100 text-blue-700",
};

const POLL_MS = 24 * 60 * 60 * 1000; // re-check every 24 hours

const readSeen = (key) => {
  try {
    return JSON.parse(localStorage.getItem(key)) || [];
  } catch {
    return [];
  }
};

const Header = ({ user, sidebarOpen, setSidebarOpen }) => {
  const navigate = useNavigate();
  const location = useLocation();

  const [announcements, setAnnouncements] = useState([]);
  const storageKey = `seenAnnouncements:${user?._id}`;
  const [seenIds, setSeenIds] = useState(() => readSeen(storageKey));

  /* ── Fetch active announcements (and poll) ── */
  const knownIdsRef = useRef(null);

  const loadAnnouncements = useCallback(async () => {
    try {
      const res = await getActiveNotifications();
      if (!res?.success) return;

      const list = res.notifications || [];
      setAnnouncements(list);

      // A new announcement showed up -> refresh the dashboard list too
      const ids = list.map((n) => n._id);
      const prev = knownIdsRef.current;
      knownIdsRef.current = ids;
      if (prev && ids.some((id) => !prev.includes(id))) {
        window.dispatchEvent(new Event("announcements:refresh"));
      }
    } catch (err) {
      console.error("Failed to fetch announcements", err);
    }
  }, []);

  /* Initial load + polling */
  useEffect(() => {
    if (!user?._id) return;
    setSeenIds(readSeen(storageKey));
    loadAnnouncements();
    const t = setInterval(loadAnnouncements, POLL_MS);
    return () => clearInterval(t);
  }, [user?._id, storageKey, loadAnnouncements]);

  /* Refetch whenever the user navigates to another page */
  useEffect(() => {
    if (user?._id) loadAnnouncements();
  }, [location.pathname, user?._id, loadAnnouncements]);

  /* Refetch when the tab becomes visible again, and when the app
     itself says announcements changed (see step 2) */
  useEffect(() => {
    const onVisible = () => {
      if (document.visibilityState === "visible") loadAnnouncements();
    };
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("focus", loadAnnouncements);
    window.addEventListener("announcements:changed", loadAnnouncements);
    return () => {
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("focus", loadAnnouncements);
      window.removeEventListener("announcements:changed", loadAnnouncements);
    };
  }, [loadAnnouncements]);

  /* ── Unseen = active announcements this user hasn't opened yet ── */
  const unseenCount = useMemo(
    () => announcements.filter((n) => !seenIds.includes(n._id)).length,
    [announcements, seenIds]
  );

  const handleBellClick = () => {
    const ids = announcements.map((n) => n._id);
    setSeenIds(ids);
    try {
      localStorage.setItem(storageKey, JSON.stringify(ids));
    } catch {
      /* storage blocked – ignore */
    }

    const alreadyOnDashboard = location.pathname === "/dashboard";
    navigate("/dashboard");

    setTimeout(() => {
      // Already on the dashboard -> it won't remount, so ask it to refetch
      if (alreadyOnDashboard) {
        window.dispatchEvent(new Event("announcements:refresh"));
      }
      document
        .getElementById("announcements")
        ?.scrollIntoView({ behavior: "smooth", block: "start" });
    }, 150);
  };

  return (
    <header className="sticky top-0 z-40 h-16 border-b border-slate-200 bg-white shadow-sm dark:border-slate-700 dark:bg-slate-900">
      <div className="h-full flex items-center justify-between px-4 lg:px-6">
        {/* Left */}
        <div className="flex items-center gap-4">
          <button
            onClick={() => setSidebarOpen(!sidebarOpen)}
            className="lg:hidden p-2 rounded-lg hover:bg-slate-100"
          >
            {sidebarOpen ? (
              <X className="h-6 w-6 text-slate-700" />
            ) : (
              <Menu className="h-6 w-6 text-slate-700" />
            )}
          </button>

          <img
            src={iArtLogo}
            alt="iART"
            className="h-10 w-auto object-contain"
          />
        </div>

        {/* Right */}
        <div className="flex items-center gap-2">
          {/* Announcement bell */}
          {announcements.length > 0 && (
            <button
              type="button"
              onClick={handleBellClick}
              aria-label={
                unseenCount > 0
                  ? `${unseenCount} new announcement${unseenCount > 1 ? "s" : ""}`
                  : "Announcements"
              }
              title={unseenCount > 0 ? "New announcement" : "Announcements"}
              className="relative cursor-pointer rounded-full p-2 text-slate-600 transition hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              <Bell
                size={22}
                className={unseenCount > 0 ? "animate-pulse text-amber-500" : ""}
              />
              {unseenCount > 0 && (
                <span className="absolute right-1.5 top-1.5 flex h-3 w-3">
                  <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-rose-400 opacity-75" />
                  <span className="relative inline-flex h-3 w-3 rounded-full bg-rose-500 ring-2 ring-white dark:ring-slate-900" />
                </span>
              )}
            </button>
          )}

          <ThemeToggle />
          <div
            onClick={() => navigate("/account")}
            className="flex cursor-pointer items-center gap-3 rounded-xl px-2 py-1 transition hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            {/* Profile */}
            {user?.profilePhoto ? (
              <img
                src={user.profilePhoto}
                alt={user.name}
                className="h-11 w-11 rounded-full border border-slate-200 object-cover dark:border-slate-600"
              />
            ) : (
              <div className="flex h-11 w-11 items-center justify-center rounded-full bg-blue-100 font-semibold text-blue-700 dark:bg-blue-900 dark:text-blue-200">
                {user?.name?.charAt(0)?.toUpperCase() || <User size={18} />}
              </div>
            )}

            {/* User Details */}
            <div className="hidden min-w-0 flex-col leading-tight sm:flex">
              <h3 className="truncate font-semibold text-slate-800 dark:text-slate-100">
                {user?.name || "User"}
              </h3>

              <div className="flex flex-wrap items-center gap-2">
                {user?.employeeId && (
                  <span className="text-xs text-slate-500 dark:text-slate-400">
                    {user.employeeId}
                  </span>
                )}

                {user?.designation && (
                  <>
                    <span className="text-slate-300 dark:text-slate-600">•</span>
                    <span className="max-w-[180px] truncate text-xs text-slate-500 dark:text-slate-400">
                      {user.designation}
                    </span>
                  </>
                )}
              </div>
            </div>

            {/* Role Badge */}
            <div
              className={`hidden items-center gap-1 rounded-full px-3 py-1 text-xs font-semibold capitalize md:flex ${roleStyles[user?.role] ||
                "bg-slate-100 text-slate-700 dark:bg-slate-700 dark:text-slate-200"
                }`}
            >
              <ShieldCheck size={13} />
              {user?.role?.toUpperCase()}
            </div>
          </div>
        </div>
      </div>
    </header>
  );
};

export default Header;