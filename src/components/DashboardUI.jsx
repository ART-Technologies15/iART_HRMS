import React, { useState } from "react";
import {
    Cake,
    ChevronDown,
    Minus,
    TrendingDown,
    TrendingUp,
} from "lucide-react";

/* Shared building blocks for the employee Dashboard and the AdminDashboard.
   Place this file at: src/components/DashboardUI.jsx */

/* ───────────────────────── Helpers ───────────────────────── */

export const getGreeting = () => {
    const h = new Date().getHours();
    if (h < 12) return "Good morning";
    if (h < 17) return "Good afternoon";
    return "Good evening";
};

const formatShortDate = (d) =>
    new Date(d).toLocaleDateString("en-IN", { day: "numeric", month: "short" });

const initials = (name = "") =>
    name
        .trim()
        .split(/\s+/)
        .slice(0, 2)
        .map((p) => p[0]?.toUpperCase())
        .join("");

const AVATAR_PALETTE = [
    "bg-orange-100 text-orange-700",
    "bg-blue-100 text-blue-700",
    "bg-green-100 text-green-700",
    "bg-purple-100 text-purple-700",
    "bg-amber-100 text-amber-700",
];

const avatarClassFor = (id = "") => {
    let hash = 0;
    for (let i = 0; i < id.length; i++) hash += id.charCodeAt(i);
    return AVATAR_PALETTE[hash % AVATAR_PALETTE.length];
};

/* ───────────────────────── Panel ───────────────────────── */

export const Panel = ({
    id,
    title,
    subtitle,
    count,
    action,
    children,
    className = "",
    bodyClassName = "p-5",
}) => (
    <section
        id={id}
        className={`rounded-2xl border border-slate-200 bg-white shadow-sm ${className}`}
    >
        <header className="flex items-start justify-between gap-3 border-b border-slate-100 px-5 py-4">
            <div className="min-w-0">
                <div className="flex items-center gap-2">
                    <h2 className="text-sm font-semibold text-slate-800">{title}</h2>
                    {typeof count === "number" && count > 0 && (
                        <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-600">
                            {count}
                        </span>
                    )}
                </div>
                {subtitle && (
                    <p className="mt-0.5 text-xs text-slate-500">{subtitle}</p>
                )}
            </div>
            {action}
        </header>
        <div className={bodyClassName}>{children}</div>
    </section>
);

export const EmptyState = ({ icon: Icon, text }) => (
    <div className="flex flex-col items-center justify-center gap-2 py-8 text-center">
        <div className="flex h-10 w-10 items-center justify-center rounded-full bg-slate-100 text-slate-400">
            <Icon size={18} />
        </div>
        <p className="text-sm text-slate-500">{text}</p>
    </div>
);

/* ───────────────────────── Stat card ───────────────────────── */

export const Trend = ({ change, inverse = false }) => {
    const n = Number(change) || 0;

    if (Math.abs(n) < 0.05) {
        return (
            <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-500">
                <Minus size={11} /> 0%
            </span>
        );
    }

    const up = n > 0;
    const good = inverse ? !up : up; // for "Late %", going up is bad
    const Icon = up ? TrendingUp : TrendingDown;

    return (
        <span
            className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold ${good ? "bg-emerald-50 text-emerald-700" : "bg-rose-50 text-rose-700"
                }`}
        >
            <Icon size={11} />
            {up ? "+" : ""}
            {n.toFixed(1)}%
        </span>
    );
};

/**
 * Either pass `change` (+ `compareLabel`) to show a trend chip,
 * or pass `hint` to show a short line of text instead.
 * Pass `onClick` to make the whole card a button.
 */
export const StatCard = ({
    icon: Icon,
    label,
    value,
    change,
    inverse,
    compareLabel,
    hint,
    tone = "blue",
    loading,
    onClick,
}) => {
    const tones = {
        green: "bg-emerald-50 text-emerald-600",
        red: "bg-rose-50 text-rose-600",
        blue: "bg-sky-50 text-sky-600",
        amber: "bg-amber-50 text-amber-600",
        purple: "bg-violet-50 text-violet-600",
    };

    const Wrapper = onClick ? "button" : "div";

    return (
        <Wrapper
            type={onClick ? "button" : undefined}
            onClick={onClick}
            className={`w-full rounded-2xl border border-slate-200 bg-white p-4 text-left shadow-sm sm:p-5 ${onClick
                ? "cursor-pointer transition hover:border-slate-300 hover:shadow-md focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
                : ""
                }`}
        >
            <div className="flex items-center justify-between gap-3">
                <span className="text-sm font-medium text-slate-500">{label}</span>
                <div
                    className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${tones[tone]}`}
                >
                    <Icon size={18} />
                </div>
            </div>

            {loading ? (
                <div className="mt-4 animate-pulse space-y-2">
                    <div className="h-8 w-24 rounded bg-slate-100" />
                    <div className="h-4 w-32 rounded bg-slate-100" />
                </div>
            ) : (
                <>
                    <p className="mt-3 text-2xl font-semibold tracking-tight text-slate-900 sm:text-3xl">
                        {value}
                    </p>

                    {hint ? (
                        <p className="mt-2 text-xs text-slate-500">{hint}</p>
                    ) : (
                        change !== undefined && (
                            <div className="mt-2 flex flex-wrap items-center gap-2">
                                <Trend change={change} inverse={inverse} />
                                {compareLabel && (
                                    <span className="text-xs text-slate-400">{compareLabel}</span>
                                )}
                            </div>
                        )
                    )}
                </>
            )}
        </Wrapper>
    );
};

/* ───────────────────────── Announcement row ───────────────────────── */

export const AnnouncementItem = ({ notification }) => {
    const [open, setOpen] = useState(false);
    const accent = notification.color || "#3B82F6";
    const formattedBody = (notification.body || "").replace(/\\n/g, "\n");
    const isLong =
        formattedBody.length > 120 || formattedBody.split(/\r?\n/).length > 2;

    return (
        <li
            className="rounded-xl border border-slate-100 p-4"
            style={{ borderLeft: `4px solid ${accent}` }}
        >
            <div className="flex flex-col gap-1 sm:flex-row sm:items-start sm:justify-between sm:gap-3">
                <h3 className="text-sm font-semibold text-slate-800">
                    {notification.title}
                </h3>
                <span className="shrink-0 text-[11px]">
                    {formatShortDate(notification.dateFrom)} –{" "}
                    {formatShortDate(notification.dateTo)}
                </span>
            </div>

            <p
                className={`mt-1.5 whitespace-pre-line break-words text-sm leading-relaxed text-slate-600 ${open ? "" : "line-clamp-2"
                    }`}
            >
                {formattedBody}
            </p>

            {isLong && (
                <button
                    type="button"
                    onClick={() => setOpen((v) => !v)}
                    className="mt-1.5 inline-flex cursor-pointer items-center gap-1 text-xs font-semibold text-indigo-600 hover:text-indigo-700"
                >
                    {open ? "Show less" : "Read more"}
                    <ChevronDown
                        size={12}
                        className={`transition-transform ${open ? "rotate-180" : ""}`}
                    />
                </button>
            )}
        </li>
    );
};

/* ───────────────────────── Birthday row ───────────────────────── */

export const BirthdayItem = ({ person }) => (
    <li className="flex items-center gap-3 rounded-xl p-2 hover:bg-slate-50">
        {person.profilePhoto ? (
            <img
                src={person.profilePhoto}
                alt={person.name}
                className="h-10 w-10 shrink-0 rounded-full object-cover"
            />
        ) : (
            <div
                className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-sm font-semibold ${avatarClassFor(
                    person._id
                )}`}
            >
                {initials(person.name) || "?"}
            </div>
        )}

        <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-medium text-slate-800">
                {person.name}
            </p>
            <p className="truncate text-xs text-slate-500">
                {[person.designation, person.department].filter(Boolean).join(" · ") ||
                    "—"}
            </p>
        </div>

        <Cake size={16} className="shrink-0 text-amber-500" />
    </li>
);