import { memo } from "react";
import {
  Check,
  Eye,
  GitBranch,
  MessageSquare,
  Pencil,
  Trash2,
  UserPlus,
} from "lucide-react";
import ActionDropdown from "../../reusableComponents/ActionDropdown";
import AssigneeAvatarStack from "./AssigneeAvatarStack";
import TaskStatusMenu from "./TaskStatusMenu";
import {
  PRIORITY_CONFIG,
  formatTaskDate,
  isTaskOverdue,
  normalizeStatus,
} from "../../constants/taskConstants";

/**
 * Primary title cell with optimistic completion checkbox, 1-line description,
 * project chip (All-projects view), subtask/comment counters, and `isMine` accent.
 */
export const TaskTitleCell = memo(
  ({ task, parentTitle, showProjectChip, onOpenTask, onToggleComplete }) => {
    const status = normalizeStatus(task?.status);
    const isDone = status.kind === "done";
    const canChangeStatus = Boolean(task?.permissions?.canChangeStatus);
    const subtaskTotal = Number(task?.subtaskSummary?.total ?? 0);
    const subtaskDone = Number(task?.subtaskSummary?.done ?? 0);
    const commentCount = Number(task?.commentCount ?? 0);
    const parentId = task?.parentTask?._id || task?.parentTask || "";
    const resolvedParentTitle =
      task?.parentTask?.title || parentTitle || (parentId ? "Parent task" : "");

    return (
      <div
        className={`flex min-w-[220px] items-start gap-2.5 ${
          task?.isMine
            ? "border-l-2 border-l-[#4EA3F7] pl-2.5 dark:border-l-sky-400"
            : ""
        }`}
      >
        <button
          type="button"
          disabled={!canChangeStatus}
          onClick={(e) => {
            e.stopPropagation();
            if (canChangeStatus) onToggleComplete(task);
          }}
          aria-label={
            isDone
              ? `Reopen ${task.title}`
              : `Mark ${task.title} as complete`
          }
          title={
            !canChangeStatus
              ? "You do not have permission to change this task's status"
              : isDone
                ? "Reopen task"
                : "Mark complete"
          }
          className={`mt-0.5 flex h-4.5 w-4.5 shrink-0 items-center justify-center rounded border transition ${
            isDone
              ? "border-emerald-500 bg-emerald-500 text-white"
              : "border-slate-300 bg-white hover:border-blue-500 dark:border-zinc-600 dark:bg-[#1b1b1f] dark:hover:border-sky-400"
          } disabled:cursor-not-allowed disabled:opacity-45`}
        >
          {isDone && <Check className="h-3 w-3" strokeWidth={3} />}
        </button>

        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onOpenTask(task);
              }}
              className={`text-left text-sm font-semibold transition hover:text-blue-600 dark:hover:text-sky-400 ${
                isDone
                  ? "text-slate-400 line-through dark:text-zinc-500"
                  : "text-slate-800 dark:text-zinc-100"
              }`}
            >
              {task.title}
            </button>

            {showProjectChip && task.project?.name && (
              <span className="inline-flex items-center gap-1 rounded-md bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold text-slate-600 dark:bg-zinc-800 dark:text-zinc-300">
                {task.project.code || task.project.name}
              </span>
            )}

            {task.section && (
              <span className="rounded bg-blue-50 px-1.5 py-0.5 text-[10px] font-medium text-blue-700 dark:bg-sky-500/15 dark:text-sky-300">
                {task.section}
              </span>
            )}
          </div>

          {parentId && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onOpenTask({ _id: parentId });
              }}
              className="mt-0.5 inline-flex max-w-full items-center gap-1 truncate text-[11px] font-medium text-slate-500 hover:text-blue-600 dark:text-zinc-400 dark:hover:text-sky-400"
              title={`Open parent task: ${resolvedParentTitle}`}
            >
              <span>↳ {resolvedParentTitle}</span>
            </button>
          )}

          {task.description && (
            <p className="mt-0.5 line-clamp-1 text-xs text-slate-500 dark:text-zinc-400">
              {task.description}
            </p>
          )}

          {(subtaskTotal > 0 || commentCount > 0) && (
            <div className="mt-1 flex items-center gap-3 text-[11px] text-slate-400 dark:text-zinc-500">
              {subtaskTotal > 0 && (
                <span className="inline-flex items-center gap-1">
                  <GitBranch className="h-3 w-3" />
                  {subtaskDone}/{subtaskTotal}
                </span>
              )}
              {commentCount > 0 && (
                <span className="inline-flex items-center gap-1">
                  <MessageSquare className="h-3 w-3" />
                  {commentCount}
                </span>
              )}
            </div>
          )}
        </div>
      </div>
    );
  },
);

TaskTitleCell.displayName = "TaskTitleCell";

export const TaskPriorityCell = memo(({ priority }) => {
  const cfg = PRIORITY_CONFIG[priority] || PRIORITY_CONFIG.medium;
  return (
    <span
      className={`inline-flex rounded-md px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide ${cfg.badgeClass}`}
    >
      {cfg.label}
    </span>
  );
});

TaskPriorityCell.displayName = "TaskPriorityCell";

export const TaskDueDateCell = memo(({ task }) => {
  const overdue = isTaskOverdue(task);
  return (
    <span
      className={`whitespace-nowrap text-xs font-medium ${
        overdue
          ? "font-semibold text-red-600 dark:text-red-400"
          : "text-slate-600 dark:text-zinc-300"
      }`}
    >
      {task?.dueDate ? formatTaskDate(task.dueDate) : "No due date"}
      {overdue && " · Overdue"}
    </span>
  );
});

TaskDueDateCell.displayName = "TaskDueDateCell";

export const TaskStatusCell = memo(
  ({ task, projectStatuses, getStatusesForProject, onStatusChange }) => (
    <TaskStatusMenu
      task={task}
      projectStatuses={projectStatuses}
      canChange={Boolean(task?.permissions?.canChangeStatus)}
      getStatusesForProject={getStatusesForProject}
      onSelectStatus={onStatusChange}
    />
  ),
);

TaskStatusCell.displayName = "TaskStatusCell";

export const TaskActionsCell = memo(
  ({ task, onOpenTask, onEditTask, onAssignTask, onDeleteTask }) => {
    const perms = task?.permissions || {};
    const actions = [
      {
        label: "Open",
        icon: Eye,
        onClick: () => onOpenTask(task),
      },
      ...(perms.canEdit
        ? [
            {
              label: "Edit",
              icon: Pencil,
              onClick: () => onEditTask(task),
            },
          ]
        : []),
      ...(perms.canAssign
        ? [
            {
              label: "Assign",
              icon: UserPlus,
              onClick: () => onAssignTask(task),
            },
          ]
        : []),
      ...(perms.canDelete
        ? [
            { divider: true },
            {
              label: "Delete",
              icon: Trash2,
              className:
                "text-red-600 hover:bg-red-50 dark:text-red-400 dark:hover:bg-red-500/15 cursor-pointer",
              onClick: () => onDeleteTask(task),
            },
          ]
        : []),
    ];

    return <ActionDropdown openOn="click" actions={actions} />;
  },
);

TaskActionsCell.displayName = "TaskActionsCell";

export { AssigneeAvatarStack };
