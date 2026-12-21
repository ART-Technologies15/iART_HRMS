import { useEffect, useMemo, useState } from "react";
import { toast } from "react-toastify";
import {
  assignTaskUsers,
  createTask,
  getMyTasks,
  getProjectMembers,
  getProjectStatuses,
  getTaskById,
  unassignTaskUser,
  updateTask,
  updateTaskStatus,
} from "../../api/projectApi";
import {
  PRIORITY_OPTIONS,
  TASK_TITLE_MAX_LENGTH,
  formatTaskDate,
  normalizeMember,
  normalizeStatus,
} from "../../constants/taskConstants";
import { parseApiError } from "../../helper/apiError";
import FormModal from "../../reusableComponents/FormModal";
import Input from "../../reusableComponents/Input";
import Select from "../../reusableComponents/Select";
import Textarea from "../../reusableComponents/Textarea";
import MemberMultiPicker from "./MemberMultiPicker";

const INITIAL_FORM = {
  projectId: "",
  title: "",
  description: "",
  priority: "medium",
  status: "backlog",
  startDate: "",
  dueDate: "",
  section: "",
  parentTask: "",
  tagsText: "",
  estimatedHours: "",
  assigneeIds: [],
};

const normalizeMembersPayload = (res) => {
  const raw = res?.data?.members ?? res?.data ?? res?.members ?? [];
  if (!Array.isArray(raw)) return [];
  const seen = new Set();
  const result = [];
  raw.forEach((item) => {
    const normalized = normalizeMember(item);
    if (normalized && !seen.has(normalized._id)) {
      seen.add(normalized._id);
      result.push(normalized);
    }
  });
  return result;
};

const TaskFormModal = ({
  isOpen,
  mode = "create", // "create" | "edit" | "assign"
  task = null,
  parentTask = null,
  hideParentSelect = false,
  projects = [],
  lockedProjectId = "",
  onClose,
  onSuccess,
}) => {
  const [form, setForm] = useState(INITIAL_FORM);
  const [initialStatusKey, setInitialStatusKey] = useState("backlog");
  const [initialAssigneeIds, setInitialAssigneeIds] = useState([]);
  const [statuses, setStatuses] = useState([]);
  const [members, setMembers] = useState([]);
  const [parentTasks, setParentTasks] = useState([]);
  const [hasSubtasks, setHasSubtasks] = useState(false);
  const [depsLoading, setDepsLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [fieldErrors, setFieldErrors] = useState({});

  const isAssignOnly = mode === "assign";
  const isEdit = mode === "edit";
  const isSubtaskCreate = mode === "create" && Boolean(parentTask?._id);
  const shouldHideParentSelect = isSubtaskCreate || hideParentSelect;
  const effectiveLockedProjectId = isSubtaskCreate
    ? String(parentTask?.project?._id || parentTask?.project || lockedProjectId || "")
    : lockedProjectId;
  const isParentDisabled = !form.projectId || (isEdit && hasSubtasks);

  useEffect(() => {
    if (!isOpen) return;
    setFieldErrors({});

    if ((isEdit || isAssignOnly) && task) {
      const pid = String(task.project?._id || task.project || lockedProjectId || "");
      const statusKey = normalizeStatus(task.status).key || "backlog";
      const parentId = String(task.parentTask?._id || task.parentTask || "");
      const assigneeIds = (task.assignees || [])
        .map((a) => String(a.user?._id || a._id || a))
        .filter(Boolean);

      setInitialStatusKey(statusKey);
      setInitialAssigneeIds(assigneeIds);
      setHasSubtasks(Number(task.subtaskSummary?.total || 0) > 0);
      setForm({
        projectId: pid,
        title: task.title || "",
        description: task.description || "",
        priority: task.priority || "medium",
        status: statusKey,
        startDate: task.startDate ? String(task.startDate).slice(0, 10) : "",
        dueDate: task.dueDate ? String(task.dueDate).slice(0, 10) : "",
        section: task.section || "",
        parentTask: parentId,
        tagsText: Array.isArray(task.tags) ? task.tags.join(", ") : "",
        estimatedHours:
          task.estimatedHours !== undefined && task.estimatedHours !== null
            ? String(task.estimatedHours)
            : "",
        assigneeIds,
      });

      if (task._id) {
        getTaskById(task._id)
          .then((res) => {
            if (!res?.success) return;
            const detail = res.data || {};
            const t = detail.task || {};
            const fullAssignees = (detail.assignees || [])
              .map((a) => String(a.user?._id || a._id || a))
              .filter(Boolean);
            const fullParentId = String(
              detail.parent?._id || t.parentTask?._id || t.parentTask || "",
            );
            setHasSubtasks(
              Number(detail.subtaskSummary?.total || t.subtaskSummary?.total || 0) > 0,
            );
            setInitialAssigneeIds(fullAssignees);
            setForm((prev) => ({
              ...prev,
              parentTask: fullParentId || prev.parentTask,
              estimatedHours:
                t.estimatedHours !== undefined && t.estimatedHours !== null
                  ? String(t.estimatedHours)
                  : prev.estimatedHours,
              tagsText: Array.isArray(t.tags)
                ? t.tags.join(", ")
                : prev.tagsText,
              assigneeIds: fullAssignees,
            }));
          })
          .catch(() => {});
      }
    } else if (isSubtaskCreate && parentTask) {
      const parentProjectId = String(
        parentTask.project?._id || parentTask.project || lockedProjectId || "",
      );
      const parentAssigneeIds = (parentTask.assignees || [])
        .map((a) => String(a.user?._id || a._id || a))
        .filter(Boolean);
      setInitialStatusKey("backlog");
      setInitialAssigneeIds([]);
      setHasSubtasks(false);
      setForm({
        ...INITIAL_FORM,
        projectId: parentProjectId,
        title: parentTask.draftTitle || "",
        priority: parentTask.priority || "medium",
        section: parentTask.section || "",
        parentTask: String(parentTask._id),
        dueDate: "",
        assigneeIds: parentAssigneeIds,
      });
    } else {
      const defaultPid = lockedProjectId || "";
      setInitialStatusKey("backlog");
      setInitialAssigneeIds([]);
      setHasSubtasks(false);
      setForm({ ...INITIAL_FORM, projectId: defaultPid });
    }
  }, [isOpen, isEdit, isAssignOnly, isSubtaskCreate, task, parentTask, lockedProjectId]);

  // Load statuses and members whenever selected project changes
  useEffect(() => {
    if (!isOpen || !form.projectId) {
      setStatuses([]);
      setMembers([]);
      setParentTasks([]);
      return undefined;
    }

    let active = true;
    setDepsLoading(true);

    Promise.all([
      isAssignOnly
        ? Promise.resolve(null)
        : getProjectStatuses(form.projectId),
      getProjectMembers(form.projectId),
      isAssignOnly || shouldHideParentSelect
        ? Promise.resolve(null)
        : getMyTasks({
            project: form.projectId,
            topLevel: true,
            limit: 100,
          }).catch(() => null),
    ])
      .then(([statusRes, memberRes, topTasksRes]) => {
        if (!active) return;

        if (statusRes?.success) {
          const activeList = (statusRes.data?.statuses || []).filter(
            (s) => s.isActive !== false,
          );
          setStatuses(activeList);

          setForm((prev) => {
            const exists = activeList.some((s) => s.key === prev.status);
            if (exists) return prev;
            const fallback =
              activeList.find((s) => s.key === "backlog")?.key ||
              activeList[0]?.key ||
              "backlog";
            return { ...prev, status: fallback };
          });
        }

        if (memberRes) {
          setMembers(normalizeMembersPayload(memberRes));
        }

        if (topTasksRes?.success) {
          const list = Array.isArray(topTasksRes.data?.tasks)
            ? topTasksRes.data.tasks
            : [];
          setParentTasks(
            list.filter((item) => String(item._id) !== String(task?._id || "")),
          );
        }
      })
      .catch((err) => {
        if (active) {
          toast.error(parseApiError(err, "Unable to load project data").message);
        }
      })
      .finally(() => {
        if (active) setDepsLoading(false);
      });

    return () => {
      active = false;
    };
  }, [isOpen, form.projectId, isAssignOnly, shouldHideParentSelect, task?._id]);

  const projectOptions = useMemo(() => {
    const list = [...(projects || [])];
    const pObj = parentTask?.project;
    if (
      pObj &&
      typeof pObj === "object" &&
      pObj._id &&
      !list.some((p) => String(p._id) === String(pObj._id))
    ) {
      list.push(pObj);
    }
    return list.map((p) => ({
      value: p._id,
      label: p.code ? `${p.name} (${p.code})` : p.name,
    }));
  }, [projects, parentTask?.project]);

  const statusOptions = useMemo(
    () =>
      statuses.map((s) => ({
        value: s.key,
        label: s.label,
      })),
    [statuses],
  );

  const parentTaskOptions = useMemo(
    () =>
      parentTasks.map((t) => ({
        value: t._id,
        label: t.title,
      })),
    [parentTasks],
  );

  const handleProjectChange = (nextProjectId) => {
    setForm((prev) => ({
      ...prev,
      projectId: nextProjectId,
      status: "backlog",
      parentTask: "",
      assigneeIds: [],
    }));
    setFieldErrors((prev) => ({ ...prev, project: undefined }));
  };

  const validateClient = () => {
    const errs = {};
    if (!form.projectId) errs.project = "Project is required";
    if (!isAssignOnly) {
      const trimmedTitle = form.title.trim();
      if (!trimmedTitle) errs.title = "Title is required";
      else if (trimmedTitle.length > TASK_TITLE_MAX_LENGTH) {
        errs.title = `Title must be at most ${TASK_TITLE_MAX_LENGTH} characters`;
      }
      if (form.startDate && form.dueDate && form.dueDate < form.startDate) {
        errs.dueDate = "Due date must be on or after start date";
      }
    }
    setFieldErrors(errs);
    return Object.keys(errs).length === 0;
  };

  const handleAssignSubmit = async () => {
    const prevSet = new Set(initialAssigneeIds.map(String));
    const nextSet = new Set(form.assigneeIds.map(String));
    const toAdd = form.assigneeIds.filter((id) => !prevSet.has(String(id)));
    const toRemove = initialAssigneeIds.filter((id) => !nextSet.has(String(id)));

    if (toAdd.length === 0 && toRemove.length === 0) {
      onClose?.();
      return;
    }

    if (toAdd.length > 0) {
      await assignTaskUsers(task._id, { userIds: toAdd });
    }
    for (const userId of toRemove) {
      await unassignTaskUser(task._id, userId);
    }
    toast.success("Task assignees updated");
    onSuccess?.();
    onClose?.();
  };

  const handleSubmit = async () => {
    if (!validateClient()) return;

    setSubmitting(true);
    setFieldErrors({});
    try {
      if (isAssignOnly) {
        await handleAssignSubmit();
        return;
      }

      const tags = form.tagsText
        .split(",")
        .map((t) => t.trim())
        .filter(Boolean);

      const estimated =
        form.estimatedHours !== "" ? Number(form.estimatedHours) : undefined;

      if (isEdit && task?._id) {
        const updatePayload = {
          title: form.title.trim(),
          description: form.description.trim(),
          priority: form.priority,
          startDate: form.startDate || null,
          dueDate: form.dueDate || null,
          section: form.section.trim() || undefined,
          parentTask: form.parentTask || null,
          tags,
          ...(estimated !== undefined ? { estimatedHours: estimated } : {}),
          assigneeIds: form.assigneeIds,
        };

        const putRes = await updateTask(task._id, updatePayload);
        if (!putRes?.success) {
          toast.error(putRes?.message || "Unable to update task");
          return;
        }

        if (form.status && form.status !== initialStatusKey) {
          try {
            await updateTaskStatus(task._id, { status: form.status });
            toast.success("Task and status updated");
          } catch (statusErr) {
            const parsed = parseApiError(
              statusErr,
              "Task details saved, but status update failed",
            );
            toast.error(`Task details saved, but status update failed: ${parsed.message}`);
            onSuccess?.();
            onClose?.();
            return;
          }
        } else {
          toast.success("Task updated");
        }

        onSuccess?.();
        onClose?.();
      } else {
        const createPayload = {
          title: form.title.trim(),
          description: form.description.trim() || undefined,
          priority: form.priority,
          status: form.status || "backlog",
          startDate: form.startDate || null,
          dueDate: form.dueDate || null,
          section: form.section.trim() || undefined,
          parentTask: form.parentTask || null,
          tags,
          ...(estimated !== undefined ? { estimatedHours: estimated } : {}),
          assigneeIds: form.assigneeIds,
        };

        const res = await createTask(form.projectId, createPayload);
        if (res?.success) {
          toast.success(isSubtaskCreate ? "Subtask created" : "Task created");
          onSuccess?.(res.data || null);
          onClose?.();
        } else {
          toast.error(res?.message || "Unable to create task");
        }
      }
    } catch (err) {
      const parsed = parseApiError(err, "Unable to save task");
      if (Object.keys(parsed.fieldErrors).length > 0) {
        setFieldErrors(parsed.fieldErrors);
      }
      toast.error(parsed.message);
    } finally {
      setSubmitting(false);
    }
  };

  const parentDueDateStr = parentTask?.dueDate
    ? String(parentTask.dueDate).slice(0, 10)
    : "";
  const isAfterParentDue = Boolean(
    isSubtaskCreate &&
      parentDueDateStr &&
      form.dueDate &&
      form.dueDate > parentDueDateStr,
  );

  const modalTitle = isAssignOnly
    ? `Assign: ${task?.title || "Task"}`
    : isEdit
      ? "Edit Task"
      : isSubtaskCreate
        ? `Add subtask to: ${parentTask?.title || "Task"}`
        : "Add New Task";

  const submitLabel = isAssignOnly
    ? "Save Assignees"
    : isEdit
      ? "Save Changes"
      : isSubtaskCreate
        ? "Create Subtask"
        : "Create Task";

  return (
    <FormModal
      isOpen={isOpen}
      onClose={() => !submitting && onClose?.()}
      title={modalTitle}
      onSubmit={handleSubmit}
      submitting={submitting}
      submitLabel={submitLabel}
      size={isAssignOnly ? "md" : "lg"}
    >
      {!isAssignOnly && (
        <>
          <Select
            label="Project *"
            name="project"
            value={form.projectId}
            disabled={isEdit || Boolean(effectiveLockedProjectId)}
            options={projectOptions}
            placeholder="Select a project"
            error={fieldErrors.project}
            onChange={(e) => handleProjectChange(e.target.value)}
          />

          <Input
            label="Title *"
            name="title"
            value={form.title}
            maxLength={TASK_TITLE_MAX_LENGTH}
            placeholder="e.g. Implement status chip UI"
            error={fieldErrors.title}
            onChange={(e) => {
              setForm((p) => ({ ...p, title: e.target.value }));
              setFieldErrors((p) => ({ ...p, title: undefined }));
            }}
          />

          <Textarea
            label="Description"
            name="description"
            rows={3}
            value={form.description}
            placeholder="Add context, acceptance criteria, or notes..."
            error={fieldErrors.description}
            onChange={(e) =>
              setForm((p) => ({ ...p, description: e.target.value }))
            }
          />

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Select
              label="Priority"
              name="priority"
              searchOption={false}
              value={form.priority}
              options={PRIORITY_OPTIONS}
              error={fieldErrors.priority}
              onChange={(e) =>
                setForm((p) => ({ ...p, priority: e.target.value }))
              }
            />

            <Select
              label="Status"
              name="status"
              searchOption={false}
              loading={depsLoading}
              disabled={!form.projectId}
              value={form.status}
              options={statusOptions}
              placeholder={
                form.projectId ? "Select status" : "Select a project first"
              }
              error={fieldErrors.status}
              onChange={(e) =>
                setForm((p) => ({ ...p, status: e.target.value }))
              }
            />

            <Input
              label="Start date"
              name="startDate"
              type="date"
              value={form.startDate}
              error={fieldErrors.startDate}
              onChange={(e) =>
                setForm((p) => ({ ...p, startDate: e.target.value }))
              }
            />

            <div>
              <Input
                label="Due date"
                name="dueDate"
                type="date"
                value={form.dueDate}
                error={fieldErrors.dueDate}
                onChange={(e) => {
                  setForm((p) => ({ ...p, dueDate: e.target.value }));
                  setFieldErrors((p) => ({ ...p, dueDate: undefined }));
                }}
              />
              {isAfterParentDue && !fieldErrors.dueDate && (
                <p className="mt-1 text-xs text-amber-600 dark:text-amber-400">
                  Due date is after the parent task&apos;s due date (
                  {formatTaskDate(parentTask.dueDate)}).
                </p>
              )}
            </div>

            <Input
              label="Section"
              name="section"
              value={form.section}
              placeholder="e.g. Frontend, API"
              error={fieldErrors.section}
              onChange={(e) =>
                setForm((p) => ({ ...p, section: e.target.value }))
              }
            />

            <Input
              label="Estimated hours"
              name="estimatedHours"
              type="number"
              min={0}
              step="0.5"
              value={form.estimatedHours}
              placeholder="e.g. 4"
              error={fieldErrors.estimatedHours}
              onChange={(e) =>
                setForm((p) => ({ ...p, estimatedHours: e.target.value }))
              }
            />
          </div>

          <Input
            label="Tags"
            name="tags"
            value={form.tagsText}
            placeholder="Comma-separated, e.g. ui, urgent"
            error={fieldErrors.tags}
            onChange={(e) =>
              setForm((p) => ({ ...p, tagsText: e.target.value }))
            }
          />

          {!shouldHideParentSelect && (
            <Select
              label="Parent task"
              name="parentTask"
              isCrossAble
              loading={depsLoading}
              disabled={isParentDisabled}
              value={form.parentTask}
              options={parentTaskOptions}
              placeholder={
                form.projectId
                  ? "None (top-level task)"
                  : "Select a project first"
              }
              hint={
                isEdit && hasSubtasks
                  ? "This task already has subtasks, so it cannot become a subtask."
                  : "Optional. Leave empty for a top-level task."
              }
              error={fieldErrors.parentTask}
              onChange={(e) =>
                setForm((p) => ({ ...p, parentTask: e.target.value }))
              }
            />
          )}
        </>
      )}

      <MemberMultiPicker
        label="Assignees"
        members={members}
        selectedIds={form.assigneeIds}
        loading={depsLoading}
        disabled={!form.projectId}
        error={fieldErrors.assigneeIds}
        emptyMessage={
          form.projectId
            ? "No matching project members."
            : "Select a project to choose assignees."
        }
        onChange={(assigneeIds) =>
          setForm((p) => ({ ...p, assigneeIds }))
        }
      />
    </FormModal>
  );
};

export default TaskFormModal;
