import { memo } from "react";
import {
  CalendarDays,
  Clock3,
  GitBranch,
  MessageSquare,
} from "lucide-react";
import AssigneeAvatarStack from "./AssigneeAvatarStack";
import {
  PRIORITY_CONFIG,
  formatTaskDate,
  isTaskOverdue,
  normalizeStatus,
} from "../../constants/taskConstants";

const TaskBoardCard = memo(
  ({
    task,
    parentTitle,
    activeStatuses = [],
    onOpenTask,
    onStatusChange,
    onDragStart,
    onDragEnd,
  }) => {
    const status = normalizeStatus(task?.status);
    const canChangeStatus = Boolean(task?.permissions?.canChangeStatus);
    const priorityCfg = PRIORITY_CONFIG[task?.priority] || PRIORITY_CONFIG.medium;
    const overdue = isTaskOverdue(task);
    const isDone = status.kind === "done";
    const subtaskTotal = Number(task?.subtaskSummary?.total ?? 0);
    const subtaskDone = Number(task?.subtaskSummary?.done ?? 0);
    const commentCount = Number(task?.commentCount ?? 0);
    const parentId = task?.parentTask?._id || task?.parentTask || "";
    const resolvedParentTitle =
      task?.parentTask?.title || parentTitle || (parentId ? "Parent task" : "");

    return (
      <article
        draggable={canChangeStatus}
        onDragStart={(e) => {
          if (!canChangeStatus) return;
          e.dataTransfer.effectAllowed = "move";
          e.dataTransfer.setData("text/plain", task._id);
          onDragStart?.(task);
        }}
        onDragEnd={() => onDragEnd?.()}
        className={`group shrink-0 rounded-xl border border-slate-200 bg-white p-3.5 shadow-sm transition hover:-translate-y-0.5 hover:border-blue-300 hover:shadow-md dark:border-[#33333a] dark:bg-[#131316] dark:hover:border-sky-500/40 ${
          canChangeStatus ? "cursor-grab active:cursor-grabbing" : ""
        } ${
          task?.isMine
            ? "border-l-4 border-l-[#4EA3F7] dark:border-l-sky-400"
            : ""
        }`}
      >
        <div className="mb-2 flex items-center justify-between gap-2">
          <span
            className={`rounded-md px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide ${priorityCfg.badgeClass}`}
          >
            {priorityCfg.label}
          </span>

          {(subtaskTotal > 0 || commentCount > 0) && (
            <div className="flex items-center gap-2 text-[11px] text-slate-400 dark:text-zinc-500">
              {subtaskTotal > 0 && (
                <span className="inline-flex items-center gap-1" title="Subtasks">
                  <GitBranch className="h-3 w-3" />
                  {subtaskDone}/{subtaskTotal}
                </span>
              )}
              {commentCount > 0 && (
                <span className="inline-flex items-center gap-1" title="Comments">
                  <MessageSquare className="h-3 w-3" />
                  {commentCount}
                </span>
              )}
            </div>
          )}
        </div>

        <button
          type="button"
          onClick={() => onOpenTask(task)}
          className={`block w-full break-words text-left text-sm font-semibold transition hover:text-blue-600 dark:hover:text-sky-400 ${
            isDone
              ? "text-slate-400 line-through dark:text-zinc-500"
              : "text-slate-800 dark:text-zinc-100"
          }`}
        >
          {task.title}
        </button>

        {parentId && (
          <button
            type="button"
            onClick={() => onOpenTask({ _id: parentId })}
            className="mt-0.5 block max-w-full truncate text-left text-[11px] font-medium text-slate-500 hover:text-blue-600 dark:text-zinc-400 dark:hover:text-sky-400"
            title={`Open parent task: ${resolvedParentTitle}`}
          >
            ↳ {resolvedParentTitle}
          </button>
        )}

        {task.description && (
          <div className="mt-1">
            <p className="line-clamp-2 whitespace-pre-wrap break-words text-xs leading-5 text-slate-500 dark:text-zinc-400">
              {task.description}
            </p>
            <button
              type="button"
              onClick={() => onOpenTask(task)}
              className="mt-0.5 text-xs font-semibold text-blue-600 hover:text-blue-700 dark:text-sky-400 dark:hover:text-sky-300"
            >
              Read more
            </button>
          </div>
        )}

        <div className="mt-3 space-y-1.5 border-t border-slate-100 pt-2.5 text-xs dark:border-[#212125]">
          <div className="flex items-center justify-between gap-2 text-slate-500 dark:text-zinc-400">
            <span className="flex items-center gap-1.5">
              <CalendarDays className="h-3.5 w-3.5" />
              Created
            </span>
            <span className="font-medium text-slate-700 dark:text-zinc-300">
              {formatTaskDate(task.createdAt)}
            </span>
          </div>

          <div className="flex items-center justify-between gap-2 text-slate-500 dark:text-zinc-400">
            <span className="flex items-center gap-1.5">
              <Clock3 className="h-3.5 w-3.5" />
              Due
            </span>
            <span
              className={
                overdue
                  ? "font-semibold text-red-600 dark:text-red-400"
                  : "font-medium text-slate-700 dark:text-zinc-300"
              }
            >
              {task.dueDate ? formatTaskDate(task.dueDate) : "No due date"}
              {overdue && " · Overdue"}
            </span>
          </div>

          {task.createdBy?.name && (
            <p className="truncate pt-0.5 text-[11px] text-slate-400 dark:text-zinc-500">
              Created by{" "}
              <span className="font-medium text-slate-600 dark:text-zinc-300">
                {task.createdBy.name}
              </span>
            </p>
          )}
        </div>

        <div className="mt-2.5 flex items-center justify-between gap-2">
          <AssigneeAvatarStack assignees={task.assignees} size="sm" />
        </div>

        {canChangeStatus && activeStatuses.length > 0 && (
          <div className="mt-3">
            <select
              aria-label={`Move ${task.title} to status`}
              value={status.key}
              onChange={(e) => {
                const next = activeStatuses.find(
                  (s) => s.key === e.target.value,
                );
                if (next) onStatusChange(task, next);
              }}
              className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-700 outline-none focus:border-[#4EA3F7] dark:border-[#33333a] dark:bg-[#1b1b1f] dark:text-zinc-200"
            >
              {activeStatuses.map((s) => (
                <option key={s.key} value={s.key}>
                  Move to {s.label}
                </option>
              ))}
            </select>
          </div>
        )}
      </article>
    );
  },
);

TaskBoardCard.displayName = "TaskBoardCard";

export default TaskBoardCard;
