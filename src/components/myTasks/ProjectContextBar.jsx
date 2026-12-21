import { Link } from "react-router-dom";
import {
  Archive,
  ExternalLink,
  Pencil,
  SlidersHorizontal,
  Users,
} from "lucide-react";
import Button from "../../reusableComponents/Button";
import AssigneeAvatarStack from "./AssigneeAvatarStack";
import {
  PROJECT_LIFECYCLE_CONFIG,
  normalizeMember,
} from "../../constants/taskConstants";

const ProjectContextBar = ({
  project,
  projectDetail,
  members = [],
  canManageStatuses = false,
  canArchiveProject = false,
  onOpenStatuses,
  onEditProject,
  onManageMembers,
  onArchiveProject,
}) => {
  if (!project) return null;

  const info = projectDetail?.project || project;
  const canManageProject = Boolean(projectDetail?.canManage);
  const lifecycle = PROJECT_LIFECYCLE_CONFIG[info.status] || {
    label: info.status || "Active",
    badgeClass: "bg-slate-100 text-slate-700 dark:bg-zinc-800 dark:text-zinc-300",
  };
  const normalizedMembers = (members || []).map(normalizeMember).filter(Boolean);

  return (
    <div className="flex flex-col justify-between gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3 shadow-sm dark:border-[#33333a] dark:bg-[#131316] md:flex-row md:items-center">
      <div className="flex min-w-0 flex-wrap items-center gap-2.5">
        <span className="truncate text-sm font-semibold text-slate-800 dark:text-zinc-100">
          {info.name}
        </span>

        {info.code && (
          <span className="rounded-md bg-slate-100 px-2 py-0.5 text-xs font-semibold text-slate-600 dark:bg-zinc-800 dark:text-zinc-300">
            {info.code}
          </span>
        )}

        <span
          className={`inline-flex rounded-full px-2.5 py-0.5 text-[11px] font-semibold capitalize ${lifecycle.badgeClass}`}
        >
          {lifecycle.label}
        </span>

        {normalizedMembers.length > 0 && (
          <div className="ml-1 flex items-center gap-2 border-l border-slate-200 pl-3 dark:border-[#27272c]">
            <AssigneeAvatarStack
              members={normalizedMembers}
              showUnassigned={false}
              maxVisible={4}
              size="sm"
            />
            <span className="text-xs text-slate-500 dark:text-zinc-400">
              {projectDetail?.memberCount ?? normalizedMembers.length} member
              {(projectDetail?.memberCount ?? normalizedMembers.length) === 1
                ? ""
                : "s"}
            </span>
          </div>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-2">
        {(canManageStatuses || canManageProject) && (
          <Button
            variant="secondary"
            size="sm"
            onClick={onOpenStatuses}
          >
            <SlidersHorizontal className="h-3.5 w-3.5" />
            Statuses
          </Button>
        )}

        {canManageProject && (
          <>
            <Button
              variant="secondary"
              size="sm"
              onClick={onManageMembers}
            >
              <Users className="h-3.5 w-3.5" />
              Members
            </Button>

            <Button
              variant="secondary"
              size="sm"
              onClick={onEditProject}
            >
              <Pencil className="h-3.5 w-3.5" />
              Edit
            </Button>
          </>
        )}

        {canArchiveProject && (
          <Button
            variant="secondary"
            size="sm"
            onClick={onArchiveProject}
            className="text-red-600 hover:bg-red-50 dark:text-red-400 dark:hover:bg-red-500/15"
          >
            <Archive className="h-3.5 w-3.5" />
            Archive
          </Button>
        )}

        <Link
          to={`/projects/${info._id}`}
          className="btn-secondary inline-flex items-center gap-1.5 px-3 py-1.5 text-xs"
        >
          <ExternalLink className="h-3.5 w-3.5" />
          Details
        </Link>
      </div>
    </div>
  );
};

export default ProjectContextBar;
