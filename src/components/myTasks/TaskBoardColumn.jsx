import { useState } from "react";
import { Circle } from "lucide-react";
import { STATUS_KIND_MAP, hexToRgba } from "../../constants/taskConstants";
import TaskBoardCard from "./TaskBoardCard";

const TaskBoardColumn = ({
  status,
  tasks = [],
  taskTitleMap = {},
  activeStatuses = [],
  isDragging = false,
  onOpenTask,
  onStatusChange,
  onDragStart,
  onDragEnd,
  onDropTask,
}) => {
  const [isOver, setIsOver] = useState(false);

  const kindInfo = STATUS_KIND_MAP[status.kind];
  const Icon = kindInfo?.icon || Circle;
  const color = status.color || kindInfo?.defaultColor || "#64748b";

  const handleDragOver = (e) => {
    if (!isDragging) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = "move";
    if (!isOver) setIsOver(true);
  };

  const handleDragLeave = (e) => {
    if (!e.currentTarget.contains(e.relatedTarget)) {
      setIsOver(false);
    }
  };

  const handleDrop = (e) => {
    e.preventDefault();
    setIsOver(false);
    onDropTask?.(status);
  };

  return (
    <section
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
      aria-label={`${status.label} column`}
      className={`flex min-h-[26rem] min-w-[300px] flex-1 flex-col rounded-xl border p-3 transition ${
        isOver
          ? "border-blue-400 bg-blue-50/40 ring-2 ring-blue-400/40 dark:border-sky-400 dark:bg-sky-500/10"
          : "border-slate-200 bg-slate-50/80 dark:border-[#27272c] dark:bg-[#0f0f12]"
      }`}
    >
      <div
        className="mb-3 flex shrink-0 items-center justify-between rounded-lg px-3 py-2"
        style={{
          backgroundColor: hexToRgba(color, 0.14),
          color,
        }}
      >
        <div className="flex min-w-0 items-center gap-2">
          <Icon className="h-4 w-4 shrink-0" />
          <h2 className="truncate text-sm font-semibold">{status.label}</h2>
          <span className="rounded-full bg-white/75 px-2 py-0.5 text-xs font-semibold text-slate-700 dark:bg-black/30 dark:text-zinc-200">
            {tasks.length}
          </span>
        </div>
      </div>

      <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto pr-0.5">
        {tasks.map((task) => {
          const pid = task?.parentTask?._id || task?.parentTask;
          return (
            <TaskBoardCard
              key={task._id}
              task={task}
              parentTitle={pid ? taskTitleMap[String(pid)] : ""}
              activeStatuses={activeStatuses}
              onOpenTask={onOpenTask}
              onStatusChange={onStatusChange}
              onDragStart={onDragStart}
              onDragEnd={() => {
                setIsOver(false);
                onDragEnd?.();
              }}
            />
          );
        })}

        {tasks.length === 0 && (
          <div className="flex min-h-36 flex-1 flex-col items-center justify-center rounded-xl border border-dashed border-slate-200 bg-white/60 px-4 text-center dark:border-[#27272c] dark:bg-[#131316]/60">
            <Icon className="mb-2 h-5 w-5 text-slate-300 dark:text-zinc-600" />
            <p className="text-xs font-medium text-slate-500 dark:text-zinc-400">
              No {status.label.toLowerCase()} tasks
            </p>
            <p className="mt-1 text-[11px] text-slate-400 dark:text-zinc-500">
              Drag a task here to update its status.
            </p>
          </div>
        )}
      </div>
    </section>
  );
};

export default TaskBoardColumn;
