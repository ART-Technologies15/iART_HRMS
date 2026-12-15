import React, { useEffect, useRef, useState } from "react";
import { toast } from "react-toastify";
import {
  punchInAPI,
  punchOutAPI,
  getTodayStatusAPI,
} from "../api/attendaceApi";

import PunchInIllustration from "../assets/PunchInIllustration.svg";
import SuccessIllustration from "../assets/SuccessIllustration.svg";
import PunchIn from "../assets/Punch-in.svg";
import PunchOut from "../assets/Punch-out.svg";

const Spinner = () => (
  <svg
    className="animate-spin h-5 w-5 text-white shrink-0"
    xmlns="http://www.w3.org/2000/svg"
    fill="none"
    viewBox="0 0 24 24"
  >
    <circle
      className="opacity-25"
      cx="12"
      cy="12"
      r="10"
      stroke="currentColor"
      strokeWidth="4"
    />
    <path
      className="opacity-75"
      fill="currentColor"
      d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"
    />
  </svg>
);

const formatTime = (totalSeconds = 0) => {
  const hrs = Math.floor(totalSeconds / 3600);
  const mins = Math.floor((totalSeconds % 3600) / 60);
  const secs = totalSeconds % 60;
  return `${hrs} hrs ${mins} mins ${secs} seconds`;
};

const AttendanceCard = ({ onPunchOut, hasCompletedKYC }) => {
  const [statusLoading, setStatusLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [isHoliday, setIsHoliday] = useState(false);
  const [punchedIn, setPunchedIn] = useState(false);
  const [punchedOut, setPunchedOut] = useState(false);
  const [workingHours, setWorkingHours] = useState(0); // live or saved (seconds)
  const [punchLoading, setPunchLoading] = useState(false);
  const [now, setNow] = useState(new Date());

  const timerRef = useRef(null);
  const mountedRef = useRef(true);

  /* ---------- Live clock ---------- */
  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(id);
  }, []);

  /* ---------- Working-hours timer ---------- */
  const stopTimer = () => {
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
  };

  const startTimer = (punchIn) => {
    stopTimer();

    const tick = () => {
      const diff = Math.floor((Date.now() - new Date(punchIn).getTime()) / 1000);
      setWorkingHours(Math.max(diff, 0));
    };

    tick();
    timerRef.current = setInterval(tick, 1000);
  };

  /* ---------- Fetch today's status ---------- */
  const fetchStatus = async () => {
    try {
      setStatusLoading(true);
      setLoadError(false);
      stopTimer();

      const res = await getTodayStatusAPI();
      if (!mountedRef.current) return;

      setIsHoliday(!!res.isHoliday);
      setPunchedIn(!!res.punchedIn);
      setPunchedOut(!!res.punchedOut);

      if (res.punchedIn && !res.punchedOut) {
        startTimer(res.punchInTime);
      } else if (res.punchedOut) {
        setWorkingHours(res.totalSeconds || 0);
      } else {
        setWorkingHours(0);
      }
    } catch (err) {
      console.error(err);
      if (!mountedRef.current) return;
      setLoadError(true);
      toast.error("Failed to load attendance status");
    } finally {
      if (mountedRef.current) setStatusLoading(false);
    }
  };

  useEffect(() => {
    mountedRef.current = true;
    fetchStatus();
    return () => {
      mountedRef.current = false;
      stopTimer();
    };
  }, []);

  /* ---------- Punch in / out ---------- */
  const handlePunch = async () => {
    // if (!hasCompletedKYC()) {
    //   return toast.error(
    //     "Please complete your PAN, Aadhaar and Bank details from account before punching in."
    //   );
    // }
    try {
      setPunchLoading(true);

      if (!punchedIn) {
        const res = await punchInAPI();
        toast.success("Punched In successfully");
        setPunchedIn(true);
        startTimer(res.punchInTime);
      } else {
        const res = await punchOutAPI();
        toast.success("Punched Out successfully");
        setPunchedOut(true);
        stopTimer();
        setWorkingHours(res.totalSeconds || 0);
        if (onPunchOut) onPunchOut();
      }
    } catch (err) {
      toast.error(err.response?.data?.message || "Punch action failed");
      await fetchStatus();
    } finally {
      if (mountedRef.current) setPunchLoading(false);
    }
  };

  /* ---------- Button state ---------- */
  const buttonDisabled =
    statusLoading || punchLoading || isHoliday || punchedOut; // loadError stays enabled: acts as "Retry"

  const buttonColor = statusLoading
    ? "bg-gray-400"
    : loadError
      ? "bg-amber-500 hover:bg-amber-600"
      : isHoliday || punchedOut
        ? "bg-gray-400"
        : punchedIn
          ? "bg-red-500 hover:bg-red-600"
          : "bg-green-600 hover:bg-green-700";

  const renderButtonLabel = () => {
    if (statusLoading) {
      return (
        <span className="flex items-center justify-center gap-2">
          <Spinner /> Loading...
        </span>
      );
    }
    if (punchLoading) {
      return (
        <span className="flex items-center justify-center gap-2">
          <Spinner /> {punchedIn ? "Punching Out..." : "Punching In..."}
        </span>
      );
    }
    if (loadError) return "Couldn't load. Tap to retry";
    if (isHoliday) return "Holiday - No Punch Required";
    if (punchedOut) return "Already Punched Out";
    if (punchedIn) return "Punch Out";
    return "Punch In";
  };

  /* ---------- Status message (shown under the button) ---------- */
  const getStatus = () => {
    if (statusLoading)
      return { tone: "text-gray-500", title: "Checking today's attendance...", quote: null };
    if (loadError)
      return { tone: "text-amber-600", title: "We couldn't check your attendance status.", quote: null };
    if (isHoliday)
      return { tone: "text-gray-500", title: "Today is a non-working day.", quote: null };
    if (punchedIn && !punchedOut)
      return {
        tone: "text-green-600",
        title: "You're Checked In",
        quote: "“Success is the sum of small efforts, repeated day in and day out.”",
      };
    if (punchedOut)
      return { tone: "text-gray-500", title: "You've completed today's punch cycle.", quote: null };
    return {
      tone: "text-blue-600",
      title: "Not Punched In Yet",
      quote: "“Every day is a new opportunity to be better than yesterday.”",
    };
  };

  const status = getStatus();

  const timeString = now.toLocaleTimeString("en-US", {
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
  });
  const dateString = now.toLocaleDateString("en-US", {
    weekday: "long",
    day: "2-digit",
    month: "long",
  });

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 sm:gap-6 items-stretch">
      {/* LEFT: Date, time & illustration */}
      <div className="bg-gray-50 rounded-2xl p-4 sm:p-5 flex flex-col items-center justify-center text-center gap-3">
        <img
          src={
            punchedIn && !punchedOut && !statusLoading
              ? SuccessIllustration
              : PunchInIllustration
          }
          alt="Attendance"
          className="w-16 h-16 sm:w-24 sm:h-24 object-contain"
        />

        <div>
          <p className="text-base sm:text-lg font-semibold text-gray-800">
            {dateString}
          </p>
          <p className="text-xl sm:text-2xl font-bold text-gray-900 mt-1 tabular-nums">
            {timeString}
          </p>
        </div>
      </div>

      {/* RIGHT: Hours, punch button, status */}
      <div className="flex flex-col justify-center gap-3 min-w-0">
        {/* Working Hours */}
        {!statusLoading && punchedIn && (
          <div className="bg-gray-50 rounded-2xl p-3 text-center w-full">
            <p className="text-xs sm:text-sm font-medium text-gray-600">
              Working Hours
            </p>
            <p className="text-base sm:text-lg font-bold text-gray-800 mt-1 tabular-nums break-words">
              {formatTime(workingHours)}
            </p>
          </div>
        )}

        {/* Punch Button */}
        <div className="flex items-center gap-2 bg-white p-2.5 sm:p-3 rounded-2xl shadow-md border border-gray-100 w-full">
          <div className="flex items-center justify-center w-10 h-10 sm:w-14 sm:h-14 shrink-0">
            <img
              src={punchedIn && !statusLoading ? PunchOut : PunchIn}
              alt="Punch"
              className="w-8 h-8 sm:w-10 sm:h-10 object-contain"
            />
          </div>

          <button
            onClick={loadError ? fetchStatus : handlePunch}
            disabled={buttonDisabled}
            aria-busy={statusLoading || punchLoading}
            className={`flex-1 min-h-[44px] px-2 py-2 cursor-pointer disabled:cursor-not-allowed rounded-lg text-sm font-semibold leading-tight text-white transition disabled:cursor-not-allowed disabled:opacity-70 ${buttonColor}`}
          >
            {renderButtonLabel()}
          </button>
        </div>

        {/* Status message, directly under the button */}
        <div className="w-full rounded-2xl bg-gray-50 px-4 py-3 text-center">
          <p className={`text-sm sm:text-base font-medium ${status.tone}`}>
            {status.title}
          </p>
          {status.quote && (
            <p className="mt-1 text-xs sm:text-sm text-gray-600 leading-relaxed">
              {status.quote}
            </p>
          )}
        </div>
      </div>
    </div>
  );
};

export default AttendanceCard;