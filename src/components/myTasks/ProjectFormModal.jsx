import { useEffect, useMemo, useState } from "react";
import { toast } from "react-toastify";
import { getAllUsers } from "../../api/authApi";
import {
  createProject,
  getProjectById,
  getProjectMembers,
  updateProject,
} from "../../api/projectApi";
import {
  PRIORITY_OPTIONS,
  PROJECT_LIFECYCLE_CONFIG,
  PROJECT_LIFECYCLE_STATUSES,
  normalizeMember,
} from "../../constants/taskConstants";
import { parseApiError } from "../../helper/apiError";
import FormModal from "../../reusableComponents/FormModal";
import Input from "../../reusableComponents/Input";
import Select from "../../reusableComponents/Select";
import Textarea from "../../reusableComponents/Textarea";
import MemberMultiPicker from "./MemberMultiPicker";

const DEFAULT_FORM = {
  name: "",
  code: "",
  description: "",
  status: "planning",
  priority: "medium",
  startDate: "",
  endDate: "",
  department: "",
  managerId: "",
  assignmentType: "all",
  memberIds: [],
};

const ProjectFormModal = ({
  isOpen,
  mode = "create",
  project = null,
  onClose,
  onSuccess,
}) => {
  const [form, setForm] = useState(DEFAULT_FORM);
  const [allUsers, setAllUsers] = useState([]);
  const [savedMembers, setSavedMembers] = useState([]);
  const [loadingDeps, setLoadingDeps] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [fieldErrors, setFieldErrors] = useState({});

  const isEdit = mode === "edit" && Boolean(project?._id);

  useEffect(() => {
    if (!isOpen) return undefined;
    let active = true;
    setFieldErrors({});
    setLoadingDeps(true);

    const baseForm =
      isEdit && project
        ? {
            name: project.name || "",
            code: project.code || "",
            description: project.description || "",
            status: project.status || "planning",
            priority: project.priority || "medium",
            startDate: project.startDate ? String(project.startDate).slice(0, 10) : "",
            endDate: project.endDate ? String(project.endDate).slice(0, 10) : "",
            department: project.department || "",
            managerId: project.manager?._id || project.managerId || "",
            assignmentType: project.assignmentType || "all",
            memberIds: [],
          }
        : DEFAULT_FORM;

    setForm(baseForm);

    const requests = [
      getAllUsers({ page: 1, limit: 1000, isActive: true, selfInclude: true }),
      ...(isEdit
        ? [getProjectById(project._id), getProjectMembers(project._id)]
        : []),
    ];

    Promise.all(requests)
      .then(([usersRes, detailRes, membersRes]) => {
        if (!active) return;
        if (usersRes?.success) {
          setAllUsers((usersRes.users || []).map(normalizeMember).filter(Boolean));
        }
        if (isEdit && detailRes?.success) {
          const proj = detailRes.data?.project || detailRes.data || {};
          const mgrId = String(proj.manager?._id || proj.managerId || "");
          const rawMembers =
            membersRes?.data?.members ??
            membersRes?.data ??
            proj.members ??
            [];
          const normalized = (Array.isArray(rawMembers) ? rawMembers : [])
            .map(normalizeMember)
            .filter(Boolean);
          setSavedMembers(normalized);
          const ids =
            proj.assignmentType === "specific"
              ? normalized
                  .map((m) => m._id)
                  .filter((id) => id !== mgrId)
              : [];

          setForm((prev) => ({
            ...prev,
            name: proj.name || prev.name,
            code: proj.code || prev.code,
            description: proj.description ?? prev.description,
            status: proj.status || prev.status,
            priority: proj.priority || prev.priority,
            startDate: proj.startDate ? String(proj.startDate).slice(0, 10) : "",
            endDate: proj.endDate ? String(proj.endDate).slice(0, 10) : "",
            department: proj.department ?? prev.department,
            managerId: mgrId,
            assignmentType: proj.assignmentType || prev.assignmentType,
            memberIds: ids,
          }));
        }
      })
      .catch(() => {})
      .finally(() => {
        if (active) setLoadingDeps(false);
      });

    return () => {
      active = false;
    };
  }, [isOpen, isEdit, project]);

  const userOptions = useMemo(
    () =>
      allUsers.map((u) => ({
        value: u._id,
        label: u.employeeId ? `${u.name} (${u.employeeId})` : u.name,
      })),
    [allUsers],
  );

  const memberPool = useMemo(() => {
    const map = new Map();
    [...allUsers, ...savedMembers].forEach((u) => {
      if (u?._id && String(u._id) !== String(form.managerId)) {
        map.set(String(u._id), u);
      }
    });
    return Array.from(map.values());
  }, [allUsers, savedMembers, form.managerId]);

  const statusOptions = useMemo(
    () =>
      PROJECT_LIFECYCLE_STATUSES.map((s) => ({
        value: s,
        label: PROJECT_LIFECYCLE_CONFIG[s]?.label || s,
      })),
    [],
  );

  const handleSubmit = async () => {
    const errs = {};
    if (!form.name.trim()) errs.name = "Project name is required";
    if (!form.code.trim()) errs.code = "Project code is required";
    if (form.startDate && form.endDate && form.endDate < form.startDate) {
      errs.endDate = "End date must be on or after start date";
    }
    if (Object.keys(errs).length > 0) {
      setFieldErrors(errs);
      return;
    }

    setSubmitting(true);
    setFieldErrors({});
    try {
      const payload = {
        name: form.name.trim(),
        code: form.code.trim(),
        description: form.description.trim() || undefined,
        status: form.status,
        priority: form.priority,
        startDate: form.startDate || undefined,
        endDate: form.endDate || undefined,
        department: form.department.trim() || undefined,
        managerId: form.managerId || undefined,
        assignmentType: form.assignmentType,
        memberIds:
          form.assignmentType === "specific"
            ? form.memberIds.filter((id) => String(id) !== String(form.managerId))
            : [],
      };

      const res = isEdit
        ? await updateProject(project._id, payload)
        : await createProject(payload);

      if (res?.success) {
        toast.success(isEdit ? "Project updated" : "Project created");
        const resultProject = res.data?.project || res.data || null;
        onSuccess?.(resultProject);
        onClose?.();
      } else {
        toast.error(res?.message || "Project action failed");
      }
    } catch (err) {
      const parsed = parseApiError(err, "Project action failed");
      if (Object.keys(parsed.fieldErrors).length > 0) {
        setFieldErrors(parsed.fieldErrors);
      }
      toast.error(parsed.message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <FormModal
      isOpen={isOpen}
      onClose={() => !submitting && onClose?.()}
      title={isEdit ? `Edit Project: ${project?.name || ""}` : "New Project"}
      onSubmit={handleSubmit}
      submitting={submitting}
      submitLabel={isEdit ? "Save Changes" : "Create Project"}
      size="lg"
    >
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div className="sm:col-span-2">
          <Input
            label="Project name *"
            name="name"
            value={form.name}
            placeholder="e.g. HRMS Revamp"
            error={fieldErrors.name}
            onChange={(e) => {
              setForm((p) => ({ ...p, name: e.target.value }));
              setFieldErrors((p) => ({ ...p, name: undefined }));
            }}
          />
        </div>

        <Input
          label="Project code *"
          name="code"
          disabled={isEdit}
          value={form.code}
          placeholder="e.g. HRMS-01"
          error={fieldErrors.code}
          onChange={(e) => {
            setForm((p) => ({ ...p, code: e.target.value }));
            setFieldErrors((p) => ({ ...p, code: undefined }));
          }}
        />

        <Input
          label="Department"
          name="department"
          value={form.department}
          placeholder="e.g. Engineering"
          error={fieldErrors.department}
          onChange={(e) =>
            setForm((p) => ({ ...p, department: e.target.value }))
          }
        />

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
          value={form.status}
          options={statusOptions}
          error={fieldErrors.status}
          onChange={(e) => setForm((p) => ({ ...p, status: e.target.value }))}
        />

        <div className="sm:col-span-2">
          <Select
            label="Manager"
            name="managerId"
            isCrossAble
            loading={loadingDeps}
            value={form.managerId}
            options={userOptions}
            placeholder="Select a project manager"
            error={fieldErrors.managerId}
            onChange={(e) => {
              const nextManagerId = e.target.value;
              setForm((p) => ({
                ...p,
                managerId: nextManagerId,
                memberIds: p.memberIds.filter(
                  (id) => String(id) !== String(nextManagerId),
                ),
              }));
            }}
          />
        </div>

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

        <Input
          label="End date"
          name="endDate"
          type="date"
          value={form.endDate}
          error={fieldErrors.endDate}
          onChange={(e) => {
            setForm((p) => ({ ...p, endDate: e.target.value }));
            setFieldErrors((p) => ({ ...p, endDate: undefined }));
          }}
        />
      </div>

      <div className="space-y-2">
        <span className="label mb-0">Project access</span>
        <div className="flex flex-wrap gap-4">
          <label className="flex cursor-pointer items-center gap-2 text-sm text-slate-700 dark:text-zinc-200">
            <input
              type="radio"
              checked={form.assignmentType === "all"}
              onChange={() =>
                setForm((p) => ({ ...p, assignmentType: "all" }))
              }
            />
            All employees
          </label>
          <label className="flex cursor-pointer items-center gap-2 text-sm text-slate-700 dark:text-zinc-200">
            <input
              type="radio"
              checked={form.assignmentType === "specific"}
              onChange={() =>
                setForm((p) => ({ ...p, assignmentType: "specific" }))
              }
            />
            Specific members
          </label>
        </div>
      </div>

      {form.assignmentType === "specific" && (
        <MemberMultiPicker
          label="Members (manager excluded)"
          members={memberPool}
          selectedIds={form.memberIds}
          loading={loadingDeps}
          onChange={(memberIds) => setForm((p) => ({ ...p, memberIds }))}
        />
      )}

      <Textarea
        label="Description"
        name="description"
        rows={3}
        value={form.description}
        placeholder="Project goals, scope, or overview..."
        error={fieldErrors.description}
        onChange={(e) =>
          setForm((p) => ({ ...p, description: e.target.value }))
        }
      />
    </FormModal>
  );
};

export default ProjectFormModal;
