import {
  Archive,
  CheckCircle2,
  Circle,
  Clock3,
  XCircle,
} from "lucide-react";

export const DEFAULT_PAGE_SIZE = 20;
export const BOARD_FETCH_LIMIT = 100;
export const SEARCH_DEBOUNCE_MS = 400;
export const COMMENT_MAX_LENGTH = 2000;
export const TASK_TITLE_MAX_LENGTH = 200;
export const STATUS_LABEL_MAX_LENGTH = 40;

export const PRIORITY_OPTIONS = [
  { value: "low", label: "Low" },
  { value: "medium", label: "Medium" },
  { value: "high", label: "High" },
  { value: "critical", label: "Critical" },
];

export const PRIORITY_CONFIG = {
  low: {
    label: "LOW",
    textLabel: "Low",
    badgeClass:
      "bg-slate-100 text-slate-600 dark:bg-zinc-800 dark:text-zinc-300",
  },
  medium: {
    label: "MEDIUM",
    textLabel: "Medium",
    badgeClass:
      "bg-blue-50 text-blue-700 dark:bg-sky-500/15 dark:text-sky-300",
  },
  high: {
    label: "HIGH",
    textLabel: "High",
    badgeClass:
      "bg-orange-50 text-orange-700 dark:bg-orange-500/15 dark:text-orange-300",
  },
  critical: {
    label: "CRITICAL",
    textLabel: "Critical",
    badgeClass:
      "bg-red-50 text-red-700 dark:bg-red-500/15 dark:text-red-300",
  },
};

export const STATUS_KINDS = [
  {
    value: "backlog",
    label: "Backlog",
    icon: Archive,
    defaultColor: "#64748b",
    description: "Queued work not yet scheduled into active execution.",
  },
  {
    value: "open",
    label: "Open",
    icon: Circle,
    defaultColor: "#0ea5e9",
    description: "Ready to start or awaiting pickup by the team.",
  },
  {
    value: "in_progress",
    label: "In Progress",
    icon: Clock3,
    defaultColor: "#3b82f6",
    description: "Actively being worked on or under review.",
  },
  {
    value: "done",
    label: "Done",
    icon: CheckCircle2,
    defaultColor: "#10b981",
    description: "Completed tasks; toggling the checkbox moves tasks here.",
  },
  {
    value: "cancelled",
    label: "Cancelled",
    icon: XCircle,
    defaultColor: "#ef4444",
    description: "Stopped or discarded work; excluded from overdue counts.",
  },
];

export const STATUS_KIND_MAP = STATUS_KINDS.reduce((acc, item) => {
  acc[item.value] = item;
  return acc;
}, {});

export const PROJECT_LIFECYCLE_STATUSES = [
  "planning",
  "active",
  "on_hold",
  "completed",
  "cancelled",
];

export const PROJECT_LIFECYCLE_CONFIG = {
  planning: {
    label: "Planning",
    badgeClass:
      "bg-slate-100 text-slate-700 dark:bg-zinc-800 dark:text-zinc-300",
  },
  active: {
    label: "Active",
    badgeClass:
      "bg-emerald-100 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300",
  },
  on_hold: {
    label: "On Hold",
    badgeClass:
      "bg-amber-100 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300",
  },
  completed: {
    label: "Completed",
    badgeClass:
      "bg-blue-100 text-blue-700 dark:bg-sky-500/15 dark:text-sky-300",
  },
  cancelled: {
    label: "Cancelled",
    badgeClass:
      "bg-red-100 text-red-700 dark:bg-red-500/15 dark:text-red-300",
  },
};

export const SORT_OPTIONS = [
  { value: "due", label: "Due date" },
  { value: "priority", label: "Priority" },
  { value: "created", label: "Recently created" },
  { value: "updated", label: "Recently updated" },
];

export const STATUS_PRESET_COLORS = [
  "#64748b",
  "#0ea5e9",
  "#3b82f6",
  "#8b5cf6",
  "#ec4899",
  "#f59e0b",
  "#10b981",
  "#ef4444",
];

export const formatTaskDate = (value) => {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return String(value);
  return date.toLocaleDateString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
};

export const formatRelativeTime = (value) => {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  const diffSec = Math.floor((Date.now() - date.getTime()) / 1000);
  if (diffSec < 60) return "just now";
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  const diffDay = Math.floor(diffHr / 24);
  if (diffDay < 7) return `${diffDay}d ago`;
  return formatTaskDate(value);
};

export const isTaskOverdue = (task) => {
  if (!task?.dueDate) return false;
  const kind = task?.status?.kind || task?.statusKind;
  if (kind === "done" || kind === "cancelled") return false;
  const due = new Date(task.dueDate);
  if (Number.isNaN(due.getTime())) return false;
  due.setHours(23, 59, 59, 999);
  return due.getTime() < Date.now();
};

/**
 * Normalizes a member record from either:
 *  - GET /projects/:id/members ("specific": { user: {...}, role } | "all": flat user)
 *  - GET /my-tasks meta.members ({ _id, name, employeeId, profilePhoto, projectRole })
 */
export const normalizeMember = (item) => {
  if (!item) return null;
  const person = item.user && typeof item.user === "object" ? item.user : item;
  const id = person?._id || item._id;
  if (!id) return null;

  return {
    _id: String(id),
    name: person.name || item.name || "Member",
    employeeId: person.employeeId || item.employeeId || "",
    department: person.department || item.department || "",
    designation: person.designation || item.designation || "",
    profilePhoto: person.profilePhoto ?? item.profilePhoto ?? null,
    projectRole: item.projectRole || item.role || person.role || "member",
  };
};

/**
 * Resolves a task status (either object { key, label, color, kind } or key string)
 * against an optional status lookup map.
 */
export const normalizeStatus = (statusValue, statusMap = null) => {
  if (statusValue && typeof statusValue === "object" && statusValue.key) {
    return {
      key: statusValue.key,
      label: statusValue.label || statusValue.key,
      color: statusValue.color || "#64748b",
      kind: statusValue.kind || "open",
    };
  }
  const key = typeof statusValue === "string" ? statusValue : "";
  if (key && statusMap && statusMap[key]) {
    return statusMap[key];
  }
  return {
    key: key || "backlog",
    label: key ? key.replace(/_/g, " ") : "Backlog",
    color: "#64748b",
    kind: "open",
  };
};

export const getInitials = (name = "") =>
  String(name)
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .map((part) => part[0])
    .join("")
    .slice(0, 2)
    .toUpperCase() || "U";

/**
 * Converts a hex color like #3b82f6 into an rgba() string for soft tinting
 * across both light and dark themes.
 */
export const hexToRgba = (hex, alpha = 0.14) => {
  if (!hex || typeof hex !== "string") {
    return `rgba(100, 116, 139, ${alpha})`;
  }
  const cleaned = hex.replace("#", "").trim();
  const full =
    cleaned.length === 3
      ? cleaned
          .split("")
          .map((c) => c + c)
          .join("")
      : cleaned;
  if (full.length !== 6) return `rgba(100, 116, 139, ${alpha})`;
  const r = parseInt(full.slice(0, 2), 16);
  const g = parseInt(full.slice(2, 4), 16);
  const b = parseInt(full.slice(4, 6), 16);
  if ([r, g, b].some(Number.isNaN)) return `rgba(100, 116, 139, ${alpha})`;
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
};

const FIELD_LABELS = {
  title: "title",
  description: "description",
  priority: "priority",
  startDate: "start date",
  dueDate: "due date",
  estimatedHours: "estimated hours",
  section: "section",
  tags: "tags",
  parentTask: "parent task",
};

const statusLabelFor = (key, statusMap) =>
  (statusMap && statusMap[key]?.label) ||
  (key ? key.replace(/_/g, " ") : "unknown");

const personNameFor = (userOrId, memberMap) => {
  if (!userOrId) return "someone";
  if (typeof userOrId === "object" && userOrId.name) return userOrId.name;
  const id = String(userOrId);
  return memberMap?.[id]?.name || "a member";
};

/**
 * Builds a concise human-readable sentence from an Activity document
 * matching ACTIVITY_ACTIONS in docs/projects-tasks-api.md.
 */
export const buildActivitySentence = (
  activity,
  { memberMap = {}, statusMap = {} } = {},
) => {
  const actorName = activity?.actor?.name || "Someone";
  const meta = activity?.meta || {};

  switch (activity?.action) {
    case "TASK_CREATED": {
      const statusLabel = meta.status
        ? statusLabelFor(meta.status, statusMap)
        : null;
      return statusLabel
        ? `${actorName} created this task in ${statusLabel}`
        : `${actorName} created this task`;
    }

    case "TASK_UPDATED": {
      const fields = Array.isArray(meta.fields)
        ? meta.fields.map((f) => FIELD_LABELS[f] || f)
        : [];
      return fields.length > 0
        ? `${actorName} updated ${fields.join(", ")}`
        : `${actorName} updated task details`;
    }

    case "TASK_DELETED":
      return `${actorName} archived this task`;

    case "TASK_ASSIGNED":
      return `${actorName} assigned ${personNameFor(meta.assignee, memberMap)}`;

    case "TASK_UNASSIGNED": {
      const targetName = personNameFor(meta.assignee, memberMap);
      if (meta.reason === "member_removed") {
        return `${targetName} was unassigned (removed from project)`;
      }
      return `${actorName} unassigned ${targetName}`;
    }

    case "TASK_STATUS_CHANGED": {
      const fromLabel = statusLabelFor(meta.from, statusMap);
      const toLabel = statusLabelFor(meta.to, statusMap);
      const base = `${actorName} moved this from ${fromLabel} to ${toLabel}`;
      return meta.remark ? `${base} — "${meta.remark}"` : base;
    }

    case "TASK_COMPLETED_TOGGLED": {
      const toLabel = statusLabelFor(meta.to, statusMap);
      return meta.completed
        ? `${actorName} marked this complete (${toLabel})`
        : `${actorName} reopened this task (${toLabel})`;
    }

    case "STATUS_CREATED":
      return `${actorName} added status ${meta.label || meta.key || ""}`.trim();

    case "STATUS_UPDATED":
      return `${actorName} updated status ${meta.key || ""}`.trim();

    case "STATUS_REORDERED":
      return `${actorName} reordered project statuses`;

    case "STATUS_REMOVED":
      return `Status ${meta.label || meta.statusKey || ""} was removed; ${meta.movedCount ?? 0} task(s) moved to Backlog`;

    case "TASKS_AUTO_MOVED":
      return `${meta.movedCount ?? 0} task(s) moved from ${statusLabelFor(meta.from, statusMap)} to ${statusLabelFor(meta.to, statusMap)}`;

    default:
      return `${actorName} updated this task`;
  }
};
