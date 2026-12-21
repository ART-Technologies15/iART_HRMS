import { useCallback, useEffect, useState } from "react";
import { toast } from "react-toastify";
import {
  deleteProject,
  deleteTask,
  getProjectById,
  toggleTaskComplete,
  updateTaskStatus,
} from "../api/projectApi";
import { useAuth } from "../context/AuthContext";
import { useMyTaskProjects } from "../hooks/useMyTaskProjects";
import { useMyTasks } from "../hooks/useMyTasks";
import { useProjectStatuses } from "../hooks/useProjectStatuses";
import { useTaskFilters } from "../hooks/useTaskFilters";
import { getErrorMessage } from "../helper/apiError";
import { normalizeStatus } from "../constants/taskConstants";
import MyTasksHeader from "../components/myTasks/MyTasksHeader";
import TaskFilterBar from "../components/myTasks/TaskFilterBar";
import TaskSummaryStrip from "../components/myTasks/TaskSummaryStrip";
import ProjectContextBar from "../components/myTasks/ProjectContextBar";
import TaskListView from "../components/myTasks/TaskListView";
import TaskBoardView from "../components/myTasks/TaskBoardView";
import TaskDrawer from "../components/myTasks/TaskDrawer";
import TaskFormModal from "../components/myTasks/TaskFormModal";
import ManageStatusesModal from "../components/myTasks/ManageStatusesModal";
import ProjectFormModal from "../components/myTasks/ProjectFormModal";
import ProjectMembersModal from "../components/myTasks/ProjectMembersModal";
import Pagination from "../reusableComponents/Pagination";
import ConfirmationModal from "../reusableComponents/ConfirmationModal";
import Button from "../reusableComponents/Button";

const MyTasksPage = () => {
  const { user } = useAuth();
  const isAdminOrHr = user?.role === "admin" || user?.role === "hr";

  const { filters, updateFilters, clearFilters } = useTaskFilters();
  const {
    projects,
    loading: projectsLoading,
    refetch: refetchProjects,
  } = useMyTaskProjects();

  const {
    tasks,
    total,
    pages,
    page,
    limit,
    summary,
    meta,
    loading,
    error,
    refetch: refetchTasks,
    patchTask,
    removeTask,
    getStatusesForProject,
    invalidateProjectStatusCache,
  } = useMyTasks(filters);

  const {
    activeStatuses,
    canManage: canManageStatuses,
  } = useProjectStatuses(filters.project, {
    enabled: Boolean(filters.project),
  });

  const [projectDetail, setProjectDetail] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);
  const [drawerRefreshToken, setDrawerRefreshToken] = useState(0);
  const [statusesModalOpen, setStatusesModalOpen] = useState(false);
  const [projectModal, setProjectModal] = useState({
    open: false,
    mode: "create",
    project: null,
  });
  const [membersModalOpen, setMembersModalOpen] = useState(false);
  const [archiveProjectTarget, setArchiveProjectTarget] = useState(null);
  const [archivingProject, setArchivingProject] = useState(false);
  const [taskModal, setTaskModal] = useState({
    open: false,
    mode: "create",
    task: null,
    parentTask: null,
    hideParentSelect: false,
  });

  const loadProjectDetail = useCallback(async () => {
    if (!filters.project) {
      setProjectDetail(null);
      return;
    }
    try {
      const res = await getProjectById(filters.project);
      if (res?.success) {
        setProjectDetail(res.data || null);
      }
    } catch {
      setProjectDetail(null);
    }
  }, [filters.project]);

  useEffect(() => {
    loadProjectDetail();
  }, [loadProjectDetail]);

  const selectedProject = projects.find(
    (p) => String(p._id) === String(filters.project),
  );

  const silentRefreshCounts = useCallback(() => {
    refetchTasks({ silent: true });
    refetchProjects({ silent: true });
  }, [refetchTasks, refetchProjects]);

  const handleRefresh = useCallback(() => {
    refetchTasks();
    refetchProjects({ silent: true });
  }, [refetchTasks, refetchProjects]);

  const handleOpenTask = useCallback(
    (task) => {
      if (task?._id) updateFilters({ task: task._id });
    },
    [updateFilters],
  );

  const handleToggleComplete = useCallback(
    async (task) => {
      if (!task?._id || !task?.permissions?.canChangeStatus) return;

      const prevStatus = task.status;
      const current = normalizeStatus(prevStatus);
      const isDone = current.kind === "done";
      const optimisticStatus = isDone
        ? { key: "pending", label: "Pending", color: "#0ea5e9", kind: "open" }
        : { key: "complete", label: "Complete", color: "#10b981", kind: "done" };

      patchTask(task._id, {
        status: optimisticStatus,
        completedAt: isDone ? null : new Date().toISOString(),
      });

      try {
        const res = await toggleTaskComplete(task._id);
        if (res?.success) {
          const nextStatus = res.data?.status || optimisticStatus;
          patchTask(task._id, {
            ...(res.data?.task || {}),
            status: nextStatus,
          });
          toast.success(
            nextStatus.kind === "done" ? "Task completed" : "Task reopened",
          );
          silentRefreshCounts();
        } else {
          patchTask(task._id, { status: prevStatus, completedAt: task.completedAt });
          toast.error(res?.message || "Unable to update task status");
        }
      } catch (err) {
        patchTask(task._id, { status: prevStatus, completedAt: task.completedAt });
        toast.error(getErrorMessage(err, "Unable to update task status"));
      }
    },
    [patchTask, silentRefreshCounts],
  );

  const handleStatusChange = useCallback(
    async (task, nextStatus) => {
      if (!task?._id || !nextStatus?.key) return;
      if (normalizeStatus(task.status).key === nextStatus.key) return;

      const prevStatus = task.status;
      const optimisticStatus = {
        key: nextStatus.key,
        label: nextStatus.label,
        color: nextStatus.color,
        kind: nextStatus.kind,
      };

      patchTask(task._id, { status: optimisticStatus });

      try {
        const res = await updateTaskStatus(task._id, { status: nextStatus.key });
        if (res?.success) {
          patchTask(task._id, {
            ...(res.data?.task || {}),
            status: res.data?.status || optimisticStatus,
          });
          toast.success(`Moved to ${nextStatus.label}`);
          silentRefreshCounts();
        } else {
          patchTask(task._id, { status: prevStatus });
          toast.error(res?.message || "Unable to update status");
        }
      } catch (err) {
        patchTask(task._id, { status: prevStatus });
        toast.error(getErrorMessage(err, "Unable to update status"));
      }
    },
    [patchTask, silentRefreshCounts],
  );

  const handleConfirmDelete = async () => {
    if (!deleteTarget?._id) return;
    setDeleting(true);
    try {
      const res = await deleteTask(deleteTarget._id);
      if (res?.success) {
        const deletedId = deleteTarget._id;
        removeTask(deletedId);
        toast.success("Task archived");
        setDeleteTarget(null);
        if (filters.task === deletedId) {
          updateFilters({ task: "" });
        }
        silentRefreshCounts();
      } else {
        toast.error(res?.message || "Unable to archive task");
      }
    } catch (err) {
      toast.error(getErrorMessage(err, "Unable to archive task"));
    } finally {
      setDeleting(false);
    }
  };

  const handleConfirmArchiveProject = async () => {
    if (!archiveProjectTarget?._id) return;
    setArchivingProject(true);
    try {
      const res = await deleteProject(archiveProjectTarget._id);
      if (res?.success) {
        toast.success("Project archived");
        setArchiveProjectTarget(null);
        updateFilters({ project: "" });
        refetchProjects();
      } else {
        toast.error(res?.message || "Unable to archive project");
      }
    } catch (err) {
      toast.error(getErrorMessage(err, "Unable to archive project"));
    } finally {
      setArchivingProject(false);
    }
  };

  return (
    <div className="space-y-4">
      <MyTasksHeader
        view={filters.view}
        hasProject={Boolean(filters.project)}
        canCreateProject={isAdminOrHr}
        selectedProjectName={selectedProject?.name || ""}
        onViewChange={(view) => updateFilters({ view })}
        onBoardDisabledClick={() => {
          toast.info("Select a project first to switch to Board view.");
          const el = document.querySelector('[aria-label="Filter by project"]');
          el?.focus();
        }}
        onNewProject={() =>
          setProjectModal({ open: true, mode: "create", project: null })
        }
        onAddTask={() =>
          setTaskModal({ open: true, mode: "create", task: null })
        }
      />

      <TaskFilterBar
        filters={filters}
        projects={projects}
        projectsLoading={projectsLoading}
        meta={meta}
        loading={loading}
        onFilterChange={updateFilters}
        onClearFilters={clearFilters}
        onRefresh={handleRefresh}
      />

      <TaskSummaryStrip
        summary={summary}
        activeKind={filters.statusKind}
        overdueActive={filters.overdue}
        onSelectKind={(statusKind) => updateFilters({ statusKind })}
        onToggleOverdue={() => updateFilters({ overdue: !filters.overdue })}
      />

      {filters.project && (
        <ProjectContextBar
          project={selectedProject || projectDetail?.project}
          projectDetail={projectDetail}
          members={meta?.members || []}
          canManageStatuses={canManageStatuses}
          canArchiveProject={isAdminOrHr}
          onOpenStatuses={() => setStatusesModalOpen(true)}
          onEditProject={() =>
            setProjectModal({
              open: true,
              mode: "edit",
              project: projectDetail?.project || selectedProject,
            })
          }
          onManageMembers={() => setMembersModalOpen(true)}
          onArchiveProject={() =>
            setArchiveProjectTarget(projectDetail?.project || selectedProject)
          }
        />
      )}

      {error ? (
        <div className="rounded-xl border border-red-200 bg-white p-8 text-center dark:border-red-500/30 dark:bg-[#131316]">
          <p className="text-sm font-medium text-red-600 dark:text-red-400">
            {error}
          </p>
          <Button
            variant="secondary"
            size="sm"
            onClick={() => refetchTasks()}
            className="mt-3"
          >
            Retry
          </Button>
        </div>
      ) : filters.view === "board" && filters.project ? (
        <TaskBoardView
          tasks={tasks}
          statuses={meta?.statuses?.length ? meta.statuses : activeStatuses}
          total={total}
          loading={loading}
          onOpenTask={handleOpenTask}
          onStatusChange={handleStatusChange}
        />
      ) : (
        <TaskListView
          tasks={tasks}
          loading={loading}
          hasProject={Boolean(filters.project)}
          projectStatuses={meta?.statuses || null}
          getStatusesForProject={getStatusesForProject}
          onOpenTask={handleOpenTask}
          onToggleComplete={handleToggleComplete}
          onStatusChange={handleStatusChange}
          onEditTask={(task) =>
            setTaskModal({ open: true, mode: "edit", task })
          }
          onAssignTask={(task) =>
            setTaskModal({ open: true, mode: "assign", task })
          }
          onDeleteTask={setDeleteTarget}
        />
      )}

      {filters.view === "list" && pages > 1 && (
        <Pagination
          pagination={{
            page,
            limit,
            total,
            totalPages: pages,
            hasNextPage: page < pages,
            hasPreviousPage: page > 1,
          }}
          onPageChange={(nextPage) => updateFilters({ page: nextPage })}
        />
      )}

      <TaskDrawer
        taskId={filters.task}
        currentUser={user}
        projectCanManage={Boolean(projectDetail?.canManage)}
        getStatusesForProject={getStatusesForProject}
        refreshToken={drawerRefreshToken}
        onClose={() => updateFilters({ task: "" })}
        onOpenTask={(nextId) => updateFilters({ task: nextId })}
        onEditTask={(task) =>
          setTaskModal({
            open: true,
            mode: "edit",
            task,
            parentTask: null,
            hideParentSelect: false,
          })
        }
        onAddSubtaskWithDetails={(parent) =>
          setTaskModal({
            open: true,
            mode: "create",
            task: null,
            parentTask: parent,
            hideParentSelect: false,
          })
        }
        onEditSubtask={(sub) =>
          setTaskModal({
            open: true,
            mode: "edit",
            task: sub,
            parentTask: null,
            hideParentSelect: true,
          })
        }
        onDeleteTask={setDeleteTarget}
        onTaskUpdated={(id, patch) => {
          patchTask(id, patch);
          silentRefreshCounts();
        }}
      />

      <TaskFormModal
        isOpen={taskModal.open}
        mode={taskModal.mode}
        task={taskModal.task}
        parentTask={taskModal.parentTask}
        hideParentSelect={taskModal.hideParentSelect}
        projects={projects}
        lockedProjectId={filters.project}
        onClose={() =>
          setTaskModal({
            open: false,
            mode: "create",
            task: null,
            parentTask: null,
            hideParentSelect: false,
          })
        }
        onSuccess={() => {
          silentRefreshCounts();
          setDrawerRefreshToken((t) => t + 1);
        }}
      />

      <ManageStatusesModal
        isOpen={statusesModalOpen}
        projectId={filters.project}
        onClose={() => setStatusesModalOpen(false)}
        onStatusesChanged={() => {
          invalidateProjectStatusCache(filters.project);
          refetchTasks({ silent: true });
          refetchProjects({ silent: true });
          setDrawerRefreshToken((t) => t + 1);
        }}
      />

      <ProjectFormModal
        isOpen={projectModal.open}
        mode={projectModal.mode}
        project={projectModal.project}
        onClose={() =>
          setProjectModal({ open: false, mode: "create", project: null })
        }
        onSuccess={(savedProject) => {
          refetchProjects();
          if (projectModal.mode === "create" && savedProject?._id) {
            updateFilters({ project: savedProject._id });
          } else {
            loadProjectDetail();
            refetchTasks({ silent: true });
          }
        }}
      />

      <ProjectMembersModal
        isOpen={membersModalOpen}
        project={projectDetail?.project || selectedProject}
        canManage={Boolean(projectDetail?.canManage)}
        onClose={() => setMembersModalOpen(false)}
        onMembersChanged={() => {
          loadProjectDetail();
          refetchTasks({ silent: true });
        }}
      />

      <ConfirmationModal
        isOpen={Boolean(archiveProjectTarget)}
        onClose={() => !archivingProject && setArchiveProjectTarget(null)}
        onConfirm={handleConfirmArchiveProject}
        loading={archivingProject}
        title="Archive Project"
        message={`Archive "${archiveProjectTarget?.name || "this project"}" and all of its tasks?`}
        confirmText="Archive Project"
        confirmVariant="danger"
      />

      <ConfirmationModal
        isOpen={Boolean(deleteTarget)}
        onClose={() => !deleting && setDeleteTarget(null)}
        onConfirm={handleConfirmDelete}
        loading={deleting}
        title="Archive Task"
        message={
          Number(deleteTarget?.subtaskSummary?.total || 0) > 0
            ? `Archive "${deleteTarget?.title}" and its ${deleteTarget.subtaskSummary.total} subtask(s)?`
            : `Archive "${deleteTarget?.title}"?`
        }
        confirmText="Archive"
        confirmVariant="danger"
      />
    </div>
  );
};

export default MyTasksPage;
