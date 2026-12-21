import { UserRound } from "lucide-react";
import { formatTaskDate, getInitials } from "../../constants/taskConstants";

/**
 * Renders a compact avatar stack (max 3 + overflow badge) with hover/focus
 * tooltip showing who assigned each user and when.
 */
const AssigneeAvatarStack = ({
  assignees = [],
  members = [],
  maxVisible = 3,
  showUnassigned = true,
  size = "md",
}) => {
  const list = Array.isArray(assignees) ? assignees : [];
  const dimClass = size === "sm" ? "h-6 w-6 text-[9px]" : "h-7 w-7 text-[10px]";

  if (list.length === 0 && members.length === 0) {
    if (!showUnassigned) return null;
    return (
      <span
        className="inline-flex items-center gap-1.5 rounded-full border border-dashed border-slate-300 px-2 py-0.5 text-[11px] font-medium text-slate-400 dark:border-zinc-700 dark:text-zinc-500"
        title="Unassigned"
      >
        <UserRound className="h-3 w-3" />
        Unassigned
      </span>
    );
  }

  const items = list.length > 0 ? list : members;
  const visible = items.slice(0, maxVisible);
  const overflow = items.length - visible.length;

  return (
    <div className="flex items-center -space-x-1.5">
      {visible.map((entry, idx) => {
        const person = entry?.user && typeof entry.user === "object" ? entry.user : entry;
        const name = person?.name || "Member";
        const assignedByName = entry?.assignedBy?.name;
        const assignedAt = entry?.assignedAt ? formatTaskDate(entry.assignedAt) : "";
        const tooltip = assignedByName
          ? `${name} · Assigned by ${assignedByName}${assignedAt ? ` · ${assignedAt}` : ""}`
          : name;

        return person?.profilePhoto ? (
          <img
            key={person._id || idx}
            src={person.profilePhoto}
            alt={name}
            title={tooltip}
            className={`${dimClass} rounded-full border-2 border-white object-cover dark:border-[#131316]`}
          />
        ) : (
          <span
            key={person?._id || idx}
            title={tooltip}
            aria-label={tooltip}
            className={`inline-flex ${dimClass} items-center justify-center rounded-full border-2 border-white bg-sky-100 font-semibold text-sky-700 dark:border-[#131316] dark:bg-sky-500/20 dark:text-sky-300`}
          >
            {getInitials(name)}
          </span>
        );
      })}
      {overflow > 0 && (
        <span
          title={`${overflow} more`}
          className={`inline-flex ${dimClass} items-center justify-center rounded-full border-2 border-white bg-slate-100 px-1 font-semibold text-slate-600 dark:border-[#131316] dark:bg-zinc-800 dark:text-zinc-300`}
        >
          +{overflow}
        </span>
      )}
    </div>
  );
};

export default AssigneeAvatarStack;
