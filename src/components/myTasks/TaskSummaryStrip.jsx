import { AlertTriangle } from "lucide-react";
import { STATUS_KINDS } from "../../constants/taskConstants";

const TaskSummaryStrip = ({
  summary,
  activeKind,
  overdueActive,
  onSelectKind,
  onToggleOverdue,
}) => {
  const byKind = summary?.byKind || {};
  const overdueCount = Number(summary?.overdue ?? 0);

  return (
    <div
      className="flex flex-wrap items-center gap-2"
      role="group"
      aria-label="Task summary counts"
    >
      {STATUS_KINDS.map((kind) => {
        const Icon = kind.icon;
        const count = Number(byKind[kind.value] ?? 0);
        const isActive = activeKind === kind.value;

        return (
          <button
            key={kind.value}
            type="button"
            aria-pressed={isActive}
            onClick={() => onSelectKind(isActive ? "" : kind.value)}
            className={`inline-flex items-center gap-2 rounded-xl border px-3 py-1.5 text-xs font-medium transition ${
              isActive
                ? "border-blue-400 bg-blue-50 text-blue-700 shadow-sm dark:border-sky-500/50 dark:bg-sky-500/15 dark:text-sky-300"
                : "border-slate-200 bg-white text-slate-600 hover:border-slate-300 hover:bg-slate-50 dark:border-[#33333a] dark:bg-[#131316] dark:text-zinc-300 dark:hover:bg-[#1b1b1f]"
            }`}
          >
            <Icon
              className="h-3.5 w-3.5 shrink-0"
              style={{ color: kind.defaultColor }}
            />
            <span>{kind.label}</span>
            {/* <span className="rounded-full bg-slate-100 px-1.5 py-0.5 text-[11px] font-semibold text-slate-700 dark:bg-zinc-800 dark:text-zinc-200">
              {count}
            </span> */}
          </button>
        );
      })}

      <button
        type="button"
        aria-pressed={overdueActive}
        onClick={onToggleOverdue}
        className={`inline-flex items-center gap-2 rounded-xl border px-3 py-1.5 text-xs font-medium transition ${
          overdueActive
            ? "border-red-400 bg-red-50 text-red-700 shadow-sm dark:border-red-500/50 dark:bg-red-500/15 dark:text-red-300"
            : "border-slate-200 bg-white text-slate-600 hover:border-slate-300 hover:bg-slate-50 dark:border-[#33333a] dark:bg-[#131316] dark:text-zinc-300 dark:hover:bg-[#1b1b1f]"
        }`}
      >
        <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-red-500" />
        <span>Overdue</span>
        {/* <span className="rounded-full bg-red-50 px-1.5 py-0.5 text-[11px] font-semibold text-red-700 dark:bg-red-500/20 dark:text-red-300">
          {overdueCount}
        </span> */}
      </button>
    </div>
  );
};

export default TaskSummaryStrip;
