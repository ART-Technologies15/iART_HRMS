import React from "react";
import { Wallet, CalendarCheck, AlertCircle, History } from "lucide-react";

const formatDays = (n) => `${n} ${Math.abs(n) === 1 ? "day" : "days"}`;

const tones = {
    green: "bg-emerald-50 text-emerald-600",
    blue: "bg-blue-50 text-blue-600",
    red: "bg-rose-50 text-rose-600",
    gray: "bg-gray-100 text-gray-500",
};

const StatCard = ({ label, value, hint, icon: Icon, tone }) => (
    <div className="rounded-xl border border-gray-200 bg-white p-4 shadow-sm">
        <div className="flex items-start justify-between gap-3">
            <p className="text-sm font-medium text-gray-500">{label}</p>
            <span className={`rounded-lg p-2 ${tones[tone]}`}>
                <Icon size={18} aria-hidden="true" />
            </span>
        </div>
        <p className="mt-1 text-3xl font-semibold tabular-nums text-gray-900">
            {value}
            <span className="ml-1.5 text-sm font-normal text-gray-500">
                {Math.abs(value) === 1 ? "day" : "days"}
            </span>
        </p>
        <p className="mt-2 text-xs text-gray-500">{hint}</p>
    </div>
);

const LeaveSummary = ({
    currentMonthInfo,
    currentMonthLabel,
    previousBalance,
    previousLop,
    lastUpdated,
}) => {
    const { remainingBalance, leaveTaken, lop, isProvisionPeriod } =
        currentMonthInfo;

    return (
        <section aria-labelledby="leave-summary-title" className="space-y-3">
            {/* Section header */}
            {/* <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                    <h2
                        id="leave-summary-title"
                        className="text-base font-semibold text-gray-900"
                    >
                        Leave Summary
                    </h2>
                    <p className="text-sm text-gray-500">{currentMonthLabel}</p>
                </div>

                <span
                    className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium ${isProvisionPeriod
                        ? "border-amber-200 bg-amber-50 text-amber-700"
                        : "border-emerald-200 bg-emerald-50 text-emerald-700"
                        }`}
                >
                    <span className="h-1.5 w-1.5 rounded-full bg-current" />
                    {isProvisionPeriod ? "On Probation" : "Regular Employee"}
                </span>
            </div> */}

            {/* Current month */}
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <StatCard
                    label="Available Balance"
                    value={remainingBalance}
                    hint="After this month's usage"
                    icon={Wallet}
                    tone="green"
                />
                <StatCard
                    label="Leave Used"
                    value={leaveTaken}
                    hint="Up to yesterday"
                    icon={CalendarCheck}
                    tone="blue"
                />
                <StatCard
                    label="Loss of Pay"
                    value={lop}
                    hint={lop > 0 ? "Unpaid leave this month" : "No unpaid leave this month"}
                    icon={AlertCircle}
                    tone={lop > 0 ? "red" : "gray"}
                />
            </div>

            {/* Previous month */}
            <div className="flex flex-col gap-2 rounded-xl border border-gray-200 bg-gray-50 px-4 py-3 text-sm sm:flex-row sm:items-center sm:justify-between">
                <div className="flex flex-wrap items-center gap-x-6 gap-y-1">
                    <span className="flex items-center gap-2 font-medium text-gray-700">
                        <History size={16} aria-hidden="true" />
                        Previous Month
                    </span>
                    <span className="text-gray-500">
                        Balance:{" "}
                        <strong className="font-semibold text-gray-900">
                            {formatDays(previousBalance)}
                        </strong>
                    </span>
                    <span className="text-gray-500">
                        Loss of Pay:{" "}
                        <strong
                            className={`font-semibold ${previousLop > 0 ? "text-rose-600" : "text-gray-900"
                                }`}
                        >
                            {formatDays(previousLop)}
                        </strong>
                    </span>
                </div>
                <span className="text-xs text-gray-500">Updated: {lastUpdated}</span>
            </div>
        </section>
    );
};

export default LeaveSummary;