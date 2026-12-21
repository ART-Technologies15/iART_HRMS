import { useMemo } from "react";
import ResponsiveView from "../../reusableComponents/ResponsiveView";
import {
  AssigneeAvatarStack,
  TaskActionsCell,
  TaskDueDateCell,
  TaskPriorityCell,
  TaskStatusCell,
  TaskTitleCell,
} from "./TaskRow";

const TaskListView = ({
  tasks,
  loading,
  hasProject,
  projectStatuses,
  getStatusesForProject,
  onOpenTask,
  onToggleComplete,
  onStatusChange,
  onEditTask,
  onAssignTask,
  onDeleteTask,
}) => {
  const taskTitleMap = useMemo(() => {
    const map = {};
    (tasks || []).forEach((t) => {
      if (t?._id && t?.title) map[String(t._id)] = t.title;
    });
    return map;
  }, [tasks]);

  const columns = useMemo(
    () => [
      {
        key: "title",
        header: "Task",
        render: (row) => {
          const pid = row?.parentTask?._id || row?.parentTask;
          return (
            <TaskTitleCell
              task={row}
              parentTitle={pid ? taskTitleMap[String(pid)] : ""}
              showProjectChip={!hasProject}
              onOpenTask={onOpenTask}
              onToggleComplete={onToggleComplete}
            />
          );
        },
      },
      {
        key: "status",
        header: "Status",
        render: (row) => (
          <TaskStatusCell
            task={row}
            projectStatuses={projectStatuses}
            getStatusesForProject={getStatusesForProject}
            onStatusChange={onStatusChange}
          />
        ),
      },
      {
        key: "priority",
        header: "Priority",
        render: (row) => <TaskPriorityCell priority={row.priority} />,
      },
      {
        key: "dueDate",
        header: "Due",
        render: (row) => <TaskDueDateCell task={row} />,
      },
      {
        key: "assignees",
        header: "Assignees",
        render: (row) => (
          <div className="flex xl:justify-end">
            <AssigneeAvatarStack assignees={row.assignees} />
          </div>
        ),
      },
      {
        key: "actions",
        header: "",
        headerClassName: "w-12 text-right",
        className: "text-right",
        render: (row) => (
          <TaskActionsCell
            task={row}
            onOpenTask={onOpenTask}
            onEditTask={onEditTask}
            onAssignTask={onAssignTask}
            onDeleteTask={onDeleteTask}
          />
        ),
      },
    ],
    [
      taskTitleMap,
      hasProject,
      projectStatuses,
      getStatusesForProject,
      onOpenTask,
      onToggleComplete,
      onStatusChange,
      onEditTask,
      onAssignTask,
      onDeleteTask,
    ],
  );

  return (
    <div className="min-h-0">
      <ResponsiveView
        columns={columns}
        data={tasks}
        loading={loading}
        emptyText="No tasks match the current filters."
        onRowClick={onOpenTask}
        titleKey="title"
        actionsKey="actions"
      />
    </div>
  );
};

export default TaskListView;
