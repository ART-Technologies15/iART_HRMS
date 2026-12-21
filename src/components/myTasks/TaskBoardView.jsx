import { useMemo, useState } from "react";
import { Info } from "lucide-react";
import {
  BOARD_FETCH_LIMIT,
  normalizeStatus,
} from "../../constants/taskConstants";
import Skeleton from "../../reusableComponents/Skeleton";
import TaskBoardColumn from "./TaskBoardColumn";

const TaskBoardView = ({
  tasks = [],
  statuses = [],
  total = 0,
  loading = false,
  onOpenTask,
  onStatusChange,
}) => {
  const [draggedTask, setDraggedTask] = useState(null);

  const taskTitleMap = useMemo(() => {
    const map = {};
    tasks.forEach((t) => {
      if (t?._id && t?.title) map[String(t._id)] = t.title;
    });
    return map;
  }, [tasks]);

  const orderedStatuses = useMemo(
    () =>
      [...statuses]
        .filter((s) => s.isActive !== false)
        .sort((a, b) => (a.order ?? 0) - (b.order ?? 0)),
    [statuses],
  );

  const groupedTasks = useMemo(() => {
    const map = {};
    orderedStatuses.forEach((s) => {
      map[s.key] = [];
    });
    tasks.forEach((task) => {
      const key = normalizeStatus(task?.status).key;
      if (!map[key]) map[key] = [];
      map[key].push(task);
    });
    return map;
  }, [tasks, orderedStatuses]);

  const handleDropTask = (targetStatus) => {
    if (!draggedTask || !targetStatus?.key) return;
    const currentKey = normalizeStatus(draggedTask.status).key;
    if (currentKey !== targetStatus.key) {
      onStatusChange?.(draggedTask, targetStatus);
    }
    setDraggedTask(null);
  };

  if (loading) {
    return (
      <div className="flex gap-4 overflow-x-auto pb-2">
        {Array.from({ length: 4 }).map((_, idx) => (
          <div
            key={idx}
            className="min-w-[300px] flex-1 space-y-3 rounded-xl border border-slate-200 bg-white p-3 dark:border-[#27272c] dark:bg-[#131316]"
          >
            <Skeleton className="h-9 w-full" />
            <Skeleton className="h-32 w-full" />
            <Skeleton className="h-32 w-full" />
          </div>
        ))}
      </div>
    );
  }

  if (orderedStatuses.length === 0) {
    return (
      <div className="rounded-xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-500 dark:border-[#33333a] dark:bg-[#131316] dark:text-zinc-400">
        No statuses found for this project.
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {total > BOARD_FETCH_LIMIT && (
        <div className="flex items-center gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2 text-xs text-amber-800 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-300">
          <Info className="h-4 w-4 shrink-0" />
          <span>
            Showing first {BOARD_FETCH_LIMIT} of {total} tasks, use filters to
            narrow down.
          </span>
        </div>
      )}

      <div className="flex gap-4 overflow-x-auto pb-3">
        {orderedStatuses.map((status) => (
          <TaskBoardColumn
            key={status.key}
            status={status}
            tasks={groupedTasks[status.key] || []}
            taskTitleMap={taskTitleMap}
            activeStatuses={orderedStatuses}
            isDragging={Boolean(draggedTask)}
            onOpenTask={onOpenTask}
            onStatusChange={onStatusChange}
            onDragStart={setDraggedTask}
            onDragEnd={() => setDraggedTask(null)}
            onDropTask={handleDropTask}
          />
        ))}
      </div>
    </div>
  );
};

export default TaskBoardView;
