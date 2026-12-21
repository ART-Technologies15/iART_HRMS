import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Activity as ActivityIcon,
  ArrowLeft,
  CalendarDays,
  Check,
  Clock3,
  GitBranch,
  MessageSquare,
  Pencil,
  Plus,
  Search,
  Send,
  Tag,
  Trash2,
  UserPlus,
  X,
} from "lucide-react";
import { toast } from "react-toastify";
import {
  addTaskComment,
  assignTaskUsers,
  createTask,
  deleteTaskComment,
  getMyTasks,
  getProjectMembers,
  getTaskActivity,
  getTaskById,
  getTaskComments,
  toggleTaskComplete,
  unassignTaskUser,
  updateTaskStatus,
} from "../../api/projectApi";
import {
  COMMENT_MAX_LENGTH,
  PRIORITY_CONFIG,
  buildActivitySentence,
  formatRelativeTime,
  formatTaskDate,
  getInitials,
  hexToRgba,
  isTaskOverdue,
  normalizeMember,
  normalizeStatus,
} from "../../constants/taskConstants";
import { getErrorMessage } from "../../helper/apiError";
import Button from "../../reusableComponents/Button";
import Drawer from "../../reusableComponents/Drawer";
import Pagination from "../../reusableComponents/Pagination";
import Skeleton from "../../reusableComponents/Skeleton";
import Textarea from "../../reusableComponents/Textarea";
import AssigneeAvatarStack from "./AssigneeAvatarStack";

const MAX_PICKER_RESULTS = 50;
const COMMENTS_PAGE_SIZE = 5;
const ACTIVITY_PAGE_SIZE = 5;

const Avatar = ({ user, size = "md" }) => {
  const dim = size === "sm" ? "h-6 w-6 text-[10px]" : "h-8 w-8 text-xs";
  const name = user?.name || "User";
  if (user?.profilePhoto) {
    return (
      <img
        src={user.profilePhoto}
        alt={name}
        className={`${dim} shrink-0 rounded-full object-cover`}
      />
    );
  }
  return (
    <span
      className={`inline-flex ${dim} shrink-0 items-center justify-center rounded-full bg-sky-100 font-semibold text-sky-700 dark:bg-sky-500/20 dark:text-sky-300`}
    >
      {getInitials(name)}
    </span>
  );
};

const TaskDrawer = ({
  taskId,
  currentUser,
  projectCanManage = false,
  getStatusesForProject,
  refreshToken = 0,
  onClose,
  onOpenTask,
  onEditTask,
  onAddSubtaskWithDetails,
  onEditSubtask,
  onDeleteTask,
  onTaskUpdated,
}) => {
  const isOpen = Boolean(taskId);
  const currentUserId = String(currentUser?._id || currentUser?.id || "");

  const [detail, setDetail] = useState(null);
  const [statuses, setStatuses] = useState([]);
  const [projectMembers, setProjectMembers] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  // Assignees add-picker
  const [pickerOpen, setPickerOpen] = useState(false);
  const [memberSearch, setMemberSearch] = useState("");
  const [assigningId, setAssigningId] = useState(null);
  const [removingId, setRemovingId] = useState(null);

  // Subtasks
  const [subtaskRows, setSubtaskRows] = useState([]);
  const [newSubtaskTitle, setNewSubtaskTitle] = useState("");
  const [creatingSubtask, setCreatingSubtask] = useState(false);

  // Tabs: comments | activity
  const [activeTab, setActiveTab] = useState("comments");

  // Comments
  const [comments, setComments] = useState([]);
  const [commentsPage, setCommentsPage] = useState(1);
  const [commentsPages, setCommentsPages] = useState(1);
  const [commentsTotal, setCommentsTotal] = useState(0);
  const [commentsLimit, setCommentsLimit] = useState(COMMENTS_PAGE_SIZE);
  const [commentsLoading, setCommentsLoading] = useState(false);
  const [commentText, setCommentText] = useState("");
  const [postingComment, setPostingComment] = useState(false);

  // Activity
  const [activities, setActivities] = useState([]);
  const [activityPage, setActivityPage] = useState(1);
  const [activityPages, setActivityPages] = useState(1);
  const [activityTotal, setActivityTotal] = useState(0);
  const [activityLimit, setActivityLimit] = useState(ACTIVITY_PAGE_SIZE);
  const [activityLoading, setActivityLoading] = useState(false);

  const loadComments = useCallback(async (id, page = 1) => {
    setCommentsLoading(true);
    try {
      const res = await getTaskComments(id, { page, limit: COMMENTS_PAGE_SIZE });
      if (res?.success) {
        const data = res.data || {};
        const list = Array.isArray(data.comments) ? data.comments : [];
        setComments(list);
        setCommentsPage(Math.max(1, Number(data.page ?? page)));
        setCommentsPages(Math.max(1, Number(data.pages ?? 1)));
        setCommentsTotal(Number(data.total ?? list.length));
        setCommentsLimit(Math.max(1, Number(data.limit ?? COMMENTS_PAGE_SIZE)));
      }
    } catch (err) {
      toast.error(getErrorMessage(err, "Unable to load comments"));
    } finally {
      setCommentsLoading(false);
    }
  }, []);

  const loadActivity = useCallback(async (id, page = 1) => {
    setActivityLoading(true);
    try {
      const res = await getTaskActivity(id, { page, limit: ACTIVITY_PAGE_SIZE });
      if (res?.success) {
        const data = res.data || {};
        const list = Array.isArray(data.activities) ? data.activities : [];
        setActivities(list);
        setActivityPage(Math.max(1, Number(data.page ?? page)));
        setActivityPages(Math.max(1, Number(data.pages ?? 1)));
        setActivityTotal(Number(data.total ?? list.length));
        setActivityLimit(Math.max(1, Number(data.limit ?? ACTIVITY_PAGE_SIZE)));
      }
    } catch (err) {
      toast.error(getErrorMessage(err, "Unable to load activity"));
    } finally {
      setActivityLoading(false);
    }
  }, []);

  const loadDetail = useCallback(async () => {
    if (!taskId) return;
    setLoading(true);
    setError("");

    try {
      const res = await getTaskById(taskId);
      if (!res?.success) {
        setError(res?.message || "Unable to load task");
        setDetail(null);
        return;
      }

      const data = res.data || {};
      setDetail(data);

      const projectId = data.task?.project?._id || data.task?.project;
      if (projectId) {
        const isTopLevelTask = !data.task?.parentTask && !data.parent;
        const [statusList, membersRes, subTasksRes] = await Promise.all([
          getStatusesForProject ? getStatusesForProject(projectId) : Promise.resolve([]),
          getProjectMembers(projectId).catch(() => null),
          isTopLevelTask
            ? getMyTasks({ project: projectId, parentTask: taskId, limit: 100 }).catch(() => null)
            : Promise.resolve(null),
        ]);
        setStatuses(Array.isArray(statusList) ? statusList : []);
        const rawMembers =
          membersRes?.data?.members ?? membersRes?.data ?? membersRes?.members ?? [];
        const normalized = (Array.isArray(rawMembers) ? rawMembers : [])
          .map(normalizeMember)
          .filter(Boolean);
        setProjectMembers(normalized);
        const fetchedSubs = subTasksRes?.success && Array.isArray(subTasksRes.data?.tasks)
          ? subTasksRes.data.tasks
          : Array.isArray(data.subtasks)
            ? data.subtasks
            : [];
        setSubtaskRows(fetchedSubs);
      } else {
        setSubtaskRows(Array.isArray(data.subtasks) ? data.subtasks : []);
      }
    } catch (err) {
      setError(getErrorMessage(err, "Unable to load task"));
      setDetail(null);
    } finally {
      setLoading(false);
    }
  }, [taskId, getStatusesForProject]);

  useEffect(() => {
    if (!taskId) {
      setDetail(null);
      setSubtaskRows([]);
      setNewSubtaskTitle("");
      setComments([]);
      setCommentsPage(1);
      setCommentsPages(1);
      setCommentsTotal(0);
      setActivities([]);
      setActivityPage(1);
      setActivityPages(1);
      setActivityTotal(0);
      setPickerOpen(false);
      setMemberSearch("");
      return;
    }
    setNewSubtaskTitle("");
    setActiveTab("comments");
    setCommentText("");
    setPickerOpen(false);
    setMemberSearch("");
    loadDetail();
    loadComments(taskId, 1);
    loadActivity(taskId, 1);
  }, [taskId, refreshToken, loadDetail, loadComments, loadActivity]);

  const statusMap = useMemo(() => {
    const map = {};
    statuses.forEach((s) => {
      map[s.key] = s;
    });
    return map;
  }, [statuses]);

  const memberMap = useMemo(() => {
    const map = {};
    projectMembers.forEach((m) => {
      map[m._id] = m;
    });
    return map;
  }, [projectMembers]);

  const task = detail?.task || null;
  const currentStatus = normalizeStatus(detail?.status || task?.status, statusMap);
  const assignees = useMemo(() => detail?.assignees || [], [detail?.assignees]);
  const permissions = detail?.permissions || {};
  const isSubtask = Boolean(task?.parentTask || detail?.parent);
  const subtasks = subtaskRows;
  const subtaskSummary = detail?.subtaskSummary || {
    total: subtasks.length,
    done: subtasks.filter((s) => normalizeStatus(s.status, statusMap).kind === "done").length,
  };

  const assignedIds = useMemo(
    () => new Set(assignees.map((a) => String(a.user?._id || a._id))),
    [assignees],
  );

  const availableMembers = useMemo(() => {
    const q = memberSearch.trim().toLowerCase();
    return projectMembers
      .filter((m) => !assignedIds.has(String(m._id)))
      .filter(
        (m) =>
          !q ||
          `${m.name} ${m.employeeId} ${m.department || ""}`
            .toLowerCase()
            .includes(q),
      )
      .slice(0, MAX_PICKER_RESULTS);
  }, [projectMembers, assignedIds, memberSearch]);

  const handleStatusSelect = async (nextKey) => {
    if (!task?._id || !nextKey || nextKey === currentStatus.key) return;
    const nextMeta = statuses.find((s) => s.key === nextKey);
    const prevStatus = detail.status;

    setDetail((prev) =>
      prev ? { ...prev, status: nextMeta || { ...prev.status, key: nextKey } } : prev,
    );

    try {
      const res = await updateTaskStatus(task._id, { status: nextKey });
      if (res?.success) {
        const updatedStatus = res.data?.status || nextMeta;
        setDetail((prev) =>
          prev
            ? {
                ...prev,
                task: { ...prev.task, ...(res.data?.task || {}) },
                status: updatedStatus,
              }
            : prev,
        );
        onTaskUpdated?.(task._id, {
          ...(res.data?.task || {}),
          status: updatedStatus,
        });
        toast.success(`Moved to ${updatedStatus?.label || nextKey}`);
        loadActivity(task._id, 1);
      } else {
        setDetail((prev) => (prev ? { ...prev, status: prevStatus } : prev));
        toast.error(res?.message || "Unable to update status");
      }
    } catch (err) {
      setDetail((prev) => (prev ? { ...prev, status: prevStatus } : prev));
      toast.error(getErrorMessage(err, "Unable to update status"));
    }
  };

  const handleCreateSubtask = async () => {
    const title = newSubtaskTitle.trim();
    const projectId = task?.project?._id || task?.project;
    if (!title || !task?._id || !projectId || isSubtask) return;

    const defaultStatusKey =
      statuses.find((s) => s.isDefault)?.key ||
      statuses.find((s) => s.key === "backlog")?.key ||
      "backlog";

    setCreatingSubtask(true);
    try {
      const res = await createTask(projectId, {
        title,
        parentTask: task._id,
        status: defaultStatusKey,
        assigneeIds: [],
      });
      if (res?.success) {
        setNewSubtaskTitle("");
        const created = res.data;
        const createdStatus =
          created?.statusMeta ||
          normalizeStatus(created?.status || defaultStatusKey, statusMap);
        const optimisticSub = {
          ...created,
          status: createdStatus,
          assignees: created?.assignees || [],
          permissions: { canChangeStatus: true },
        };
        const nextList = [...subtaskRows, optimisticSub];
        const nextTotal = nextList.length;
        const nextDone = nextList.filter(
          (s) => normalizeStatus(s.status, statusMap).kind === "done",
        ).length;
        const nextSummary = { total: nextTotal, done: nextDone };

        setSubtaskRows(nextList);
        setDetail((prev) =>
          prev ? { ...prev, subtaskSummary: nextSummary } : prev,
        );
        onTaskUpdated?.(task._id, { subtaskSummary: nextSummary });
        toast.success("Subtask created");
      } else {
        toast.error(res?.message || "Unable to create subtask");
      }
    } catch (err) {
      toast.error(getErrorMessage(err, "Unable to create subtask"));
    } finally {
      setCreatingSubtask(false);
    }
  };

  const handleToggleSubtask = async (sub) => {
    if (!sub?._id) return;
    const prevStatus = sub.status;
    const current = normalizeStatus(prevStatus, statusMap);
    const isDone = current.kind === "done";
    const optimisticStatus = isDone
      ? statusMap.pending || { key: "pending", label: "Pending", color: "#0ea5e9", kind: "open" }
      : statuses.find((s) => s.kind === "done") || { key: "complete", label: "Complete", color: "#10b981", kind: "done" };

    const updateList = (list, nextStatus) =>
      list.map((item) =>
        item._id === sub._id ? { ...item, status: nextStatus } : item,
      );

    const nextRows = updateList(subtaskRows, optimisticStatus);
    const nextSummary = {
      total: nextRows.length,
      done: nextRows.filter(
        (s) => normalizeStatus(s.status, statusMap).kind === "done",
      ).length,
    };

    setSubtaskRows(nextRows);
    setDetail((prev) =>
      prev ? { ...prev, subtaskSummary: nextSummary } : prev,
    );

    try {
      const res = await toggleTaskComplete(sub._id);
      if (res?.success) {
        const resolvedStatus = res.data?.status || optimisticStatus;
        const syncedRows = updateList(nextRows, resolvedStatus);
        const syncedSummary = {
          total: syncedRows.length,
          done: syncedRows.filter(
            (s) => normalizeStatus(s.status, statusMap).kind === "done",
          ).length,
        };
        setSubtaskRows(syncedRows);
        setDetail((prev) =>
          prev ? { ...prev, subtaskSummary: syncedSummary } : prev,
        );
        onTaskUpdated?.(task._id, { subtaskSummary: syncedSummary });
      } else {
        setSubtaskRows(subtaskRows);
        setDetail((prev) =>
          prev ? { ...prev, subtaskSummary } : prev,
        );
        toast.error(res?.message || "Unable to update subtask");
      }
    } catch (err) {
      setSubtaskRows(subtaskRows);
      setDetail((prev) =>
        prev ? { ...prev, subtaskSummary } : prev,
      );
      toast.error(getErrorMessage(err, "Unable to update subtask"));
    }
  };

  const handleAddAssignee = async (userId) => {
    if (!task?._id) return;
    setAssigningId(userId);
    try {
      const res = await assignTaskUsers(task._id, { userIds: [userId] });
      if (res?.success) {
        const nextAssignees = res.data?.assignees || [];
        setDetail((prev) => (prev ? { ...prev, assignees: nextAssignees } : prev));
        onTaskUpdated?.(task._id, { assignees: nextAssignees });
        toast.success("Assignee added");
        loadActivity(task._id, 1);
      } else {
        toast.error(res?.message || "Unable to assign user");
      }
    } catch (err) {
      toast.error(getErrorMessage(err, "Unable to assign user"));
    } finally {
      setAssigningId(null);
    }
  };

  const handleRemoveAssignee = async (userId) => {
    if (!task?._id) return;
    setRemovingId(userId);
    try {
      const res = await unassignTaskUser(task._id, userId);
      if (res?.success) {
        const nextAssignees = res.data?.assignees || [];
        setDetail((prev) => (prev ? { ...prev, assignees: nextAssignees } : prev));
        onTaskUpdated?.(task._id, { assignees: nextAssignees });
        toast.success("Assignee removed");
        loadActivity(task._id, 1);
      } else {
        toast.error(res?.message || "Unable to remove assignee");
      }
    } catch (err) {
      toast.error(getErrorMessage(err, "Unable to remove assignee"));
    } finally {
      setRemovingId(null);
    }
  };

  const handlePostComment = async () => {
    const trimmed = commentText.trim();
    if (!trimmed) return;
    if (trimmed.length > COMMENT_MAX_LENGTH) {
      toast.error(`Comment must be at most ${COMMENT_MAX_LENGTH} characters`);
      return;
    }

    setPostingComment(true);
    try {
      const res = await addTaskComment(taskId, { message: trimmed });
      if (res?.success) {
        setCommentText("");
        const nextCount = Number(detail?.commentCount ?? commentsTotal) + 1;
        setDetail((prev) => (prev ? { ...prev, commentCount: nextCount } : prev));
        onTaskUpdated?.(taskId, { commentCount: nextCount });
        loadComments(taskId, 1);
        toast.success("Comment added");
      } else {
        toast.error(res?.message || "Unable to post comment");
      }
    } catch (err) {
      toast.error(getErrorMessage(err, "Unable to post comment"));
    } finally {
      setPostingComment(false);
    }
  };

  const handleDeleteComment = async (commentId) => {
    try {
      const res = await deleteTaskComment(taskId, commentId);
      if (res?.success) {
        const nextCount = Math.max(0, Number(detail?.commentCount ?? commentsTotal ?? 1) - 1);
        setDetail((prev) => (prev ? { ...prev, commentCount: nextCount } : prev));
        onTaskUpdated?.(taskId, { commentCount: nextCount });
        const targetPage =
          comments.length <= 1 && commentsPage > 1
            ? commentsPage - 1
            : commentsPage;
        loadComments(taskId, targetPage);
        toast.success("Comment deleted");
      } else {
        toast.error(res?.message || "Unable to delete comment");
      }
    } catch (err) {
      toast.error(getErrorMessage(err, "Unable to delete comment"));
    }
  };

  const priorityCfg = PRIORITY_CONFIG[task?.priority] || PRIORITY_CONFIG.medium;
  const overdue = isTaskOverdue({ ...task, status: currentStatus });

  return (
    <Drawer
      isOpen={isOpen}
      onClose={onClose}
      direction="right"
      size="560px"
      title={task?.title || "Task Details"}
    >
      {loading ? (
        <div className="space-y-4 p-5">
          <Skeleton className="h-8 w-3/4" />
          <Skeleton className="h-24 w-full" />
          <Skeleton className="h-32 w-full" />
        </div>
      ) : error || !task ? (
        <div className="p-6 text-center">
          <p className="text-sm text-red-600 dark:text-red-400">
            {error || "Task not found."}
          </p>
          <Button
            variant="secondary"
            size="sm"
            onClick={loadDetail}
            className="mt-3"
          >
            Retry
          </Button>
        </div>
      ) : (
        <div className="space-y-5 p-5">
          {/* Parent breadcrumb when viewing a subtask */}
          {detail?.parent && (
            <button
              type="button"
              onClick={() => onOpenTask?.(detail.parent._id)}
              className="flex w-full items-center gap-2 rounded-lg border border-blue-100 bg-blue-50/70 px-3 py-2 text-left text-xs font-medium text-blue-700 hover:bg-blue-100/60 dark:border-sky-500/25 dark:bg-sky-500/10 dark:text-sky-300"
            >
              <ArrowLeft className="h-3.5 w-3.5 shrink-0" />
              <span className="truncate">
                Parent: <strong>{detail.parent.title}</strong>
              </span>
            </button>
          )}

          {/* Header controls */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-4 dark:border-[#212125]">
            <div className="flex flex-wrap items-center gap-2">
              {task.project?.name && (
                <span className="inline-flex items-center gap-1 rounded-md bg-slate-100 px-2 py-1 text-xs font-semibold text-slate-700 dark:bg-zinc-800 dark:text-zinc-200">
                  {task.project.name}
                  {task.project.code && ` (${task.project.code})`}
                </span>
              )}

              <select
                aria-label="Task status"
                disabled={!permissions.canChangeStatus}
                value={currentStatus.key}
                onChange={(e) => handleStatusSelect(e.target.value)}
                style={{
                  backgroundColor: hexToRgba(currentStatus.color, 0.14),
                  color: currentStatus.color,
                  borderColor: hexToRgba(currentStatus.color, 0.35),
                }}
                className="rounded-lg border px-2.5 py-1 text-xs font-semibold outline-none disabled:cursor-not-allowed disabled:opacity-75"
              >
                {(statuses.length > 0 ? statuses : [currentStatus]).map((s) => (
                  <option key={s.key} value={s.key}>
                    {s.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex items-center gap-1.5">
              {permissions.canEdit && (
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() =>
                    onEditTask?.({
                      ...task,
                      status: currentStatus,
                      assignees,
                    })
                  }
                >
                  <Pencil className="h-3.5 w-3.5" />
                  Edit
                </Button>
              )}

              {permissions.canDelete && (
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => onDeleteTask?.(task)}
                  className="text-red-600 hover:bg-red-50 dark:text-red-400 dark:hover:bg-red-500/15"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </Button>
              )}
            </div>
          </div>

          {/* Section 1: Details */}
          <section className="space-y-3 rounded-xl border border-slate-200 bg-slate-50/70 p-4 dark:border-[#27272c] dark:bg-[#18181c]">
            <div className="flex flex-wrap items-center gap-2">
              <span
                className={`rounded-md px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide ${priorityCfg.badgeClass}`}
              >
                {priorityCfg.label}
              </span>
              {task.section && (
                <span className="rounded-md bg-white px-2 py-0.5 text-xs font-medium text-slate-600 ring-1 ring-slate-200 dark:bg-[#131316] dark:text-zinc-300 dark:ring-[#33333a]">
                  {task.section}
                </span>
              )}
              {Array.isArray(task.tags) &&
                task.tags.map((tag) => (
                  <span
                    key={tag}
                    className="inline-flex items-center gap-1 rounded-full bg-slate-200/70 px-2 py-0.5 text-[11px] font-medium text-slate-700 dark:bg-zinc-800 dark:text-zinc-300"
                  >
                    <Tag className="h-2.5 w-2.5" />
                    {tag}
                  </span>
                ))}
            </div>

            <p className="whitespace-pre-wrap text-sm leading-6 text-slate-700 dark:text-zinc-200">
              {task.description || (
                <span className="italic text-slate-400 dark:text-zinc-500">
                  No description provided.
                </span>
              )}
            </p>

            <div className="grid grid-cols-2 gap-2.5 border-t border-slate-200/80 pt-3 text-xs dark:border-[#27272c]">
              <div className="flex items-center gap-2 text-slate-600 dark:text-zinc-300">
                <CalendarDays className="h-3.5 w-3.5 text-slate-400" />
                <span>
                  Start: <strong>{formatTaskDate(task.startDate)}</strong>
                </span>
              </div>
              <div className="flex items-center gap-2 text-slate-600 dark:text-zinc-300">
                <Clock3 className="h-3.5 w-3.5 text-slate-400" />
                <span className={overdue ? "text-red-600 dark:text-red-400" : ""}>
                  Due:{" "}
                  <strong>
                    {task.dueDate ? formatTaskDate(task.dueDate) : "—"}
                  </strong>
                  {overdue && " · Overdue"}
                </span>
              </div>
              {task.estimatedHours != null && (
                <div className="text-slate-600 dark:text-zinc-300">
                  Est. hours: <strong>{task.estimatedHours}h</strong>
                </div>
              )}
              {task.createdBy?.name && (
                <div className="text-slate-600 dark:text-zinc-300">
                  Created by <strong>{task.createdBy.name}</strong> ·{" "}
                  {formatTaskDate(task.createdAt)}
                </div>
              )}
            </div>
          </section>

          {/* Section 2: Assignees */}
          <section className="space-y-2.5 rounded-xl border border-slate-200 p-4 dark:border-[#27272c]">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-zinc-400">
                Assignees ({assignees.length})
              </h3>

              <button
                type="button"
                onClick={() => setPickerOpen((p) => !p)}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-medium text-blue-600 hover:bg-blue-50 dark:border-[#33333a] dark:text-sky-400 dark:hover:bg-sky-500/15"
              >
                <UserPlus className="h-3.5 w-3.5" />
                {pickerOpen ? "Done" : "Add assignee"}
              </button>
            </div>

            {pickerOpen && (
              <div className="overflow-hidden rounded-lg border border-slate-200 bg-slate-50/50 dark:border-[#33333a] dark:bg-[#18181c]">
                <div className="relative border-b border-slate-200 dark:border-[#27272c]">
                  <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                  <input
                    type="search"
                    value={memberSearch}
                    onChange={(e) => setMemberSearch(e.target.value)}
                    placeholder="Search project members to assign..."
                    className="w-full bg-transparent py-2 pl-8 pr-3 text-xs text-slate-800 outline-none dark:text-zinc-100"
                  />
                </div>
                <div className="max-h-40 overflow-y-auto p-1">
                  {availableMembers.length === 0 ? (
                    <p className="px-3 py-3 text-center text-xs text-slate-400 dark:text-zinc-500">
                      No remaining members to add.
                    </p>
                  ) : (
                    availableMembers.map((member) => (
                      <button
                        key={member._id}
                        type="button"
                        disabled={assigningId === member._id}
                        onClick={() => handleAddAssignee(member._id)}
                        className="flex w-full items-center justify-between gap-2 rounded-md px-2.5 py-1.5 text-left text-xs hover:bg-white dark:hover:bg-[#1e1e23]"
                      >
                        <span className="flex min-w-0 items-center gap-2">
                          <Avatar user={member} size="sm" />
                          <span className="truncate font-medium text-slate-700 dark:text-zinc-200">
                            {member.name}
                          </span>
                          {member.employeeId && (
                            <span className="text-slate-400 dark:text-zinc-500">
                              {member.employeeId}
                            </span>
                          )}
                        </span>
                        <Plus className="h-3.5 w-3.5 shrink-0 text-blue-600 dark:text-sky-400" />
                      </button>
                    ))
                  )}
                </div>
              </div>
            )}

            {assignees.length === 0 ? (
              <p className="text-xs text-slate-400 dark:text-zinc-500">
                Unassigned — visible to all project members.
              </p>
            ) : (
              <ul className="space-y-2">
                {assignees.map((entry) => {
                  const person = entry.user || {};
                  const uid = String(person._id || "");
                  const assignedById = String(entry.assignedBy?._id || "");
                  const canRemove =
                    uid === currentUserId ||
                    assignedById === currentUserId ||
                    Boolean(permissions.canEdit) ||
                    projectCanManage;

                  return (
                    <li
                      key={uid}
                      className="flex items-center justify-between gap-2 rounded-lg bg-slate-50 px-3 py-2 dark:bg-[#18181c]"
                    >
                      <div className="flex min-w-0 items-center gap-2.5">
                        <Avatar user={person} size="sm" />
                        <div className="min-w-0">
                          <p className="truncate text-xs font-semibold text-slate-800 dark:text-zinc-100">
                            {person.name || "Member"}
                          </p>
                          <p className="truncate text-[11px] text-slate-500 dark:text-zinc-400">
                            {entry.assignedBy?.name
                              ? `Assigned by ${entry.assignedBy.name} on ${formatTaskDate(entry.assignedAt)}`
                              : `Assigned ${formatTaskDate(entry.assignedAt)}`}
                          </p>
                        </div>
                      </div>

                      {canRemove && (
                        <button
                          type="button"
                          disabled={removingId === uid}
                          onClick={() => handleRemoveAssignee(uid)}
                          aria-label={`Unassign ${person.name || "member"}`}
                          title="Remove assignee"
                          className="rounded p-1 text-slate-400 hover:bg-red-50 hover:text-red-600 disabled:opacity-40 dark:hover:bg-red-500/15 dark:hover:text-red-400"
                        >
                          <X className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </li>
                  );
                })}
              </ul>
            )}
          </section>

          {/* Section 3: Subtasks */}
          {(!isSubtask || subtasks.length > 0) && (
            <section className="space-y-3 rounded-xl border border-slate-200 p-4 dark:border-[#27272c]">
              <div className="flex items-center justify-between gap-2">
                <h3 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-zinc-400">
                  <GitBranch className="h-3.5 w-3.5" />
                  Subtasks
                </h3>
                <span className="text-xs font-medium text-slate-500 dark:text-zinc-400">
                  {subtaskSummary.done ?? 0}/{subtaskSummary.total ?? subtasks.length} done
                </span>
              </div>

              {Number(subtaskSummary.total || 0) > 0 && (
                <div className="h-1.5 overflow-hidden rounded-full bg-slate-100 dark:bg-zinc-800">
                  <div
                    className="h-full rounded-full bg-emerald-500 transition-all"
                    style={{
                      width: `${Math.min(
                        100,
                        Math.round(
                          ((subtaskSummary.done || 0) / subtaskSummary.total) * 100,
                        ),
                      )}%`,
                    }}
                  />
                </div>
              )}

              {subtasks.length > 0 && (
                <ul className="space-y-1.5">
                  {subtasks.map((sub) => {
                    const subStatus = normalizeStatus(sub.status, statusMap);
                    const subDone = subStatus.kind === "done";
                    const canToggleSub =
                      sub.permissions?.canChangeStatus !== false;
                    const subOverdue = isTaskOverdue({
                      ...sub,
                      status: subStatus,
                    });

                    return (
                      <li
                        key={sub._id}
                        className="flex items-center justify-between gap-2 rounded-lg border border-slate-100 bg-slate-50/70 px-3 py-2 dark:border-[#27272c] dark:bg-[#18181c]"
                      >
                        <div className="flex min-w-0 flex-1 items-center gap-2">
                          <button
                            type="button"
                            disabled={!canToggleSub}
                            onClick={() => handleToggleSubtask(sub)}
                            aria-label={
                              subDone
                                ? `Reopen ${sub.title}`
                                : `Mark ${sub.title} as complete`
                            }
                            className={`flex h-4 w-4 shrink-0 items-center justify-center rounded border transition ${
                              subDone
                                ? "border-emerald-500 bg-emerald-500 text-white"
                                : "border-slate-300 bg-white hover:border-blue-500 dark:border-zinc-600 dark:bg-[#131316] dark:hover:border-sky-400"
                            } disabled:cursor-not-allowed disabled:opacity-45`}
                          >
                            {subDone && (
                              <Check className="h-2.5 w-2.5" strokeWidth={3} />
                            )}
                          </button>

                          <button
                            type="button"
                            onClick={() => onOpenTask?.(sub._id)}
                            className={`min-w-0 flex-1 truncate text-left text-xs font-medium hover:text-blue-600 dark:hover:text-sky-400 ${
                              subDone
                                ? "text-slate-400 line-through dark:text-zinc-500"
                                : "text-slate-700 dark:text-zinc-200"
                            }`}
                          >
                            {sub.title}
                          </button>
                        </div>

                        <div className="flex shrink-0 items-center gap-2">
                          <AssigneeAvatarStack
                            assignees={sub.assignees || []}
                            maxVisible={2}
                            showUnassigned={false}
                            size="sm"
                          />

                          {sub.dueDate && (
                            <span
                              className={`whitespace-nowrap text-[11px] ${
                                subOverdue
                                  ? "font-semibold text-red-600 dark:text-red-400"
                                  : "text-slate-500 dark:text-zinc-400"
                              }`}
                            >
                              {formatTaskDate(sub.dueDate)}
                            </span>
                          )}

                          <span
                            style={{
                              backgroundColor: hexToRgba(subStatus.color, 0.14),
                              color: subStatus.color,
                            }}
                            className="rounded-full px-2 py-0.5 text-[10px] font-semibold"
                          >
                            {subStatus.label}
                          </span>

                          {sub.permissions?.canEdit !== false &&
                            onEditSubtask && (
                              <button
                                type="button"
                                onClick={() => onEditSubtask(sub)}
                                aria-label={`Edit ${sub.title}`}
                                title="Edit subtask"
                                className="rounded p-1 text-slate-400 hover:bg-white hover:text-blue-600 dark:hover:bg-[#232328] dark:hover:text-sky-400"
                              >
                                <Pencil className="h-3 w-3" />
                              </button>
                            )}
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}

              {!isSubtask && (
                <div className="space-y-2">
                  <div className="flex items-center gap-2">
                    <div className="relative flex-1">
                      <Plus className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                      <input
                        type="text"
                        value={newSubtaskTitle}
                        disabled={creatingSubtask}
                        onChange={(e) => setNewSubtaskTitle(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") {
                            e.preventDefault();
                            handleCreateSubtask();
                          }
                        }}
                        placeholder="+ Add subtask (Enter to create)"
                        aria-label="Add subtask title"
                        className="w-full rounded-lg border border-slate-200 bg-white py-1.5 pl-8 pr-3 text-xs text-slate-800 outline-none placeholder:text-slate-400 focus:border-[#4EA3F7] dark:border-[#33333a] dark:bg-[#131316] dark:text-zinc-100 dark:placeholder:text-zinc-500 dark:focus:border-sky-400"
                      />
                    </div>
                    {onAddSubtaskWithDetails && (
                      <button
                        type="button"
                        onClick={() =>
                          onAddSubtaskWithDetails({
                            ...task,
                            assignees,
                            draftTitle: newSubtaskTitle.trim(),
                          })
                        }
                        className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-blue-600 transition hover:bg-blue-50 dark:border-[#33333a] dark:bg-[#131316] dark:text-sky-400 dark:hover:bg-sky-500/15"
                      >
                        <Plus className="h-3.5 w-3.5" />
                        Add with details
                      </button>
                    )}
                  </div>
                </div>
              )}
            </section>
          )}

          {/* Section 4: Comments | Activity tabs */}
          <section className="space-y-3">
            <div
              className="flex gap-4 border-b border-slate-200 dark:border-[#27272c]"
              role="tablist"
            >
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === "comments"}
                onClick={() => setActiveTab("comments")}
                className={`inline-flex items-center gap-1.5 border-b-2 pb-2.5 text-xs font-semibold transition ${
                  activeTab === "comments"
                    ? "border-blue-600 text-blue-600 dark:border-sky-400 dark:text-sky-300"
                    : "border-transparent text-slate-500 hover:text-slate-700 dark:text-zinc-400 dark:hover:text-zinc-200"
                }`}
              >
                <MessageSquare className="h-3.5 w-3.5" />
                Comments ({detail?.commentCount ?? comments.length})
              </button>

              <button
                type="button"
                role="tab"
                aria-selected={activeTab === "activity"}
                onClick={() => setActiveTab("activity")}
                className={`inline-flex items-center gap-1.5 border-b-2 pb-2.5 text-xs font-semibold transition ${
                  activeTab === "activity"
                    ? "border-blue-600 text-blue-600 dark:border-sky-400 dark:text-sky-300"
                    : "border-transparent text-slate-500 hover:text-slate-700 dark:text-zinc-400 dark:hover:text-zinc-200"
                }`}
              >
                <ActivityIcon className="h-3.5 w-3.5" />
                Activity{activityTotal > 0 ? ` (${activityTotal})` : ""}
              </button>
            </div>

            {activeTab === "comments" ? (
              <div className="space-y-3">
                <div className="space-y-2">
                  <Textarea
                    name="comment"
                    rows={3}
                    maxLength={COMMENT_MAX_LENGTH}
                    value={commentText}
                    onChange={(e) => setCommentText(e.target.value)}
                    onKeyDown={(e) => {
                      if ((e.ctrlKey || e.metaKey) && e.key === "Enter") {
                        e.preventDefault();
                        handlePostComment();
                      }
                    }}
                    placeholder="Write a comment... (Ctrl/Cmd + Enter to send)"
                  />
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] text-slate-400 dark:text-zinc-500">
                      {commentText.length}/{COMMENT_MAX_LENGTH}
                    </span>
                    <Button
                      variant="primary"
                      size="sm"
                      loading={postingComment}
                      disabled={!commentText.trim()}
                      onClick={handlePostComment}
                    >
                      <Send className="h-3.5 w-3.5" />
                      Send
                    </Button>
                  </div>
                </div>

                {commentsLoading && comments.length === 0 ? (
                  <Skeleton className="h-16 w-full" />
                ) : comments.length === 0 ? (
                  <p className="py-4 text-center text-xs text-slate-400 dark:text-zinc-500">
                    No comments yet.
                  </p>
                ) : (
                  <div
                    className={`space-y-2.5 transition-opacity ${
                      commentsLoading ? "opacity-60" : ""
                    }`}
                  >
                    {comments.map((c) => {
                      const isOwner =
                        String(c.user?._id || c.user) === currentUserId;
                      const canDeleteComment =
                        isOwner || projectCanManage || Boolean(permissions.canEdit);

                      return (
                        <div
                          key={c._id}
                          className="rounded-xl border border-slate-100 bg-slate-50/70 p-3 dark:border-[#27272c] dark:bg-[#18181c]"
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div className="flex min-w-0 items-center gap-2">
                              <Avatar user={c.user} size="sm" />
                              <div className="min-w-0">
                                <p className="truncate text-xs font-semibold text-slate-800 dark:text-zinc-100">
                                  {c.user?.name || "Member"}
                                </p>
                                <p className="text-[11px] text-slate-400 dark:text-zinc-500">
                                  {formatRelativeTime(c.createdAt)}
                                </p>
                              </div>
                            </div>
                            {canDeleteComment && (
                              <button
                                type="button"
                                onClick={() => handleDeleteComment(c._id)}
                                aria-label="Delete comment"
                                className="rounded p-1 text-slate-400 hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-500/15 dark:hover:text-red-400"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            )}
                          </div>
                          <p className="mt-2 whitespace-pre-wrap break-words text-xs leading-5 text-slate-700 dark:text-zinc-200">
                            {c.message}
                          </p>
                        </div>
                      );
                    })}

                    <Pagination
                      pagination={{
                        page: commentsPage,
                        limit: commentsLimit,
                        total: commentsTotal,
                        totalPages: commentsPages,
                        hasNextPage: commentsPage < commentsPages,
                        hasPreviousPage: commentsPage > 1,
                      }}
                      onPageChange={(nextPage) => loadComments(taskId, nextPage)}
                      className="px-0 py-2"
                    />
                  </div>
                )}
              </div>
            ) : (
              <div className="space-y-2.5">
                {activityLoading && activities.length === 0 ? (
                  <Skeleton className="h-16 w-full" />
                ) : activities.length === 0 ? (
                  <p className="py-4 text-center text-xs text-slate-400 dark:text-zinc-500">
                    No activity recorded yet.
                  </p>
                ) : (
                  <>
                    <ul
                      className={`space-y-2.5 transition-opacity ${
                        activityLoading ? "opacity-60" : ""
                      }`}
                    >
                      {activities.map((item) => (
                        <li
                          key={item._id}
                          className="flex items-start gap-2.5 rounded-lg border border-slate-100 bg-slate-50/50 px-3 py-2.5 dark:border-[#27272c] dark:bg-[#18181c]"
                        >
                          <Avatar user={item.actor} size="sm" />
                          <div className="min-w-0 flex-1">
                            <p className="text-xs leading-5 text-slate-700 dark:text-zinc-200">
                              {buildActivitySentence(item, {
                                memberMap,
                                statusMap,
                              })}
                            </p>
                            <p className="text-[11px] text-slate-400 dark:text-zinc-500">
                              {formatRelativeTime(item.createdAt)}
                            </p>
                          </div>
                        </li>
                      ))}
                    </ul>

                    <Pagination
                      pagination={{
                        page: activityPage,
                        limit: activityLimit,
                        total: activityTotal,
                        totalPages: activityPages,
                        hasNextPage: activityPage < activityPages,
                        hasPreviousPage: activityPage > 1,
                      }}
                      onPageChange={(nextPage) => loadActivity(taskId, nextPage)}
                      className="px-0 py-2"
                    />
                  </>
                )}
              </div>
            )}
          </section>
        </div>
      )}
    </Drawer>
  );
};

export default TaskDrawer;
