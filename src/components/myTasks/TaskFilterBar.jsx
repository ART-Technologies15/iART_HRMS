import { useEffect, useRef, useState } from "react";
import {
  AlertCircle,
  Check,
  ChevronDown,
  FolderKanban,
  GitBranch,
  RefreshCw,
  RotateCcw,
  Search,
  Users,
} from "lucide-react";
import Button from "../../reusableComponents/Button";
import Input from "../../reusableComponents/Input";
import Select from "../../reusableComponents/Select";
import {
  PRIORITY_OPTIONS,
  SORT_OPTIONS,
  STATUS_KINDS,
  getInitials,
  normalizeMember,
} from "../../constants/taskConstants";

/**
 * Searchable dropdown with rich items (project code chip + open count badge,
 * or member avatar + employee ID) matching the app's Select surface tokens.
 */
const RichPicker = ({
  label,
  triggerContent,
  options,
  value,
  onSelect,
  searchable = false,
  searchPlaceholder = "Search...",
  ariaLabel,
}) => {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const rootRef = useRef(null);

  useEffect(() => {
    if (!open) {
      setQuery("");
      return undefined;
    }
    const handleOutside = (e) => {
      if (rootRef.current && !rootRef.current.contains(e.target)) {
        setOpen(false);
      }
    };
    const handleEsc = (e) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", handleOutside);
    document.addEventListener("keydown", handleEsc);
    return () => {
      document.removeEventListener("mousedown", handleOutside);
      document.removeEventListener("keydown", handleEsc);
    };
  }, [open]);

  const trimmed = query.trim().toLowerCase();
  const visible = trimmed
    ? options.filter((opt) =>
        `${opt.searchText || opt.label}`.toLowerCase().includes(trimmed),
      )
    : options;

  return (
    <div ref={rootRef} className="relative min-w-0">
      <button
        type="button"
        aria-label={ariaLabel || label}
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={() => setOpen((p) => !p)}
        className="input flex w-full items-center justify-between gap-2 text-left dark:border-[#33333a] dark:bg-[#131316] dark:text-zinc-100"
      >
        <span className="flex min-w-0 flex-1 items-center gap-2 truncate">
          {triggerContent}
        </span>
        <ChevronDown
          className={`h-4 w-4 shrink-0 text-slate-400 transition-transform ${
            open ? "rotate-180" : ""
          }`}
        />
      </button>

      {open && (
        <div
          role="listbox"
          className="dropdown-menu absolute left-0 top-full z-40 mt-1.5 w-full min-w-[240px] overflow-hidden"
        >
          {searchable && (
            <div className="border-b border-slate-100 p-2 dark:border-[#27272c]">
              <div className="relative">
                <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  autoFocus
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder={searchPlaceholder}
                  className="w-full rounded-md border border-slate-200 bg-white py-1.5 pl-8 pr-2 text-xs outline-none focus:border-[#4EA3F7] dark:border-[#33333a] dark:bg-[#1b1b1f] dark:text-zinc-100"
                />
              </div>
            </div>
          )}

          <div className="max-h-60 overflow-y-auto p-1">
            {visible.length === 0 ? (
              <p className="px-3 py-3 text-center text-xs text-slate-400 dark:text-zinc-500">
                No matches
              </p>
            ) : (
              visible.map((opt) => {
                const selected = String(value) === String(opt.value);
                return (
                  <button
                    key={opt.value || "__all"}
                    type="button"
                    role="option"
                    aria-selected={selected}
                    onClick={() => {
                      onSelect(opt.value);
                      setOpen(false);
                    }}
                    className={`dropdown-item justify-between gap-2 rounded-md ${
                      selected ? "dropdown-item-active" : ""
                    }`}
                  >
                    <span className="flex min-w-0 flex-1 items-center gap-2">
                      {opt.render ? opt.render() : opt.label}
                    </span>
                    {selected && <Check className="h-3.5 w-3.5 shrink-0" />}
                  </button>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
};

const TaskFilterBar = ({
  filters,
  projects,
  projectsLoading,
  meta,
  loading,
  onFilterChange,
  onClearFilters,
  onRefresh,
}) => {
  const activeProjects = projects || [];
  const selectedProject = activeProjects.find(
    (p) => String(p._id) === String(filters.project),
  );
  const projectMembers = (meta?.members || []).map(normalizeMember).filter(Boolean);
  const projectStatuses = meta?.statuses || [];

  const projectOptions = [
    {
      value: "",
      label: "All projects",
      searchText: "all projects",
      render: () => <span className="truncate font-medium">All projects</span>,
    },
    ...activeProjects.map((p) => ({
      value: p._id,
      label: `${p.name} (${p.code})`,
      searchText: `${p.name} ${p.code}`,
      render: () => (
        <span className="flex min-w-0 flex-1 items-center justify-between gap-2">
          <span className="flex min-w-0 items-center gap-2">
            <span className="truncate">{p.name}</span>
            {p.code && (
              <span className="shrink-0 rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold text-slate-600 dark:bg-zinc-800 dark:text-zinc-300">
                {p.code}
              </span>
            )}
          </span>
          {typeof p.counts?.open === "number" && (
            <span className="shrink-0 rounded-full bg-blue-50 px-2 py-0.5 text-[10px] font-semibold text-blue-700 dark:bg-sky-500/15 dark:text-sky-300">
              {p.counts.open}
            </span>
          )}
        </span>
      ),
    })),
  ];

  const memberOptions = [
    {
      value: "",
      label: "Everyone",
      searchText: "everyone all members",
      render: () => <span>Everyone</span>,
    },
    {
      value: "me",
      label: "Me",
      searchText: "me my tasks",
      render: () => <span className="font-medium">Me (assigned to me)</span>,
    },
    ...(filters.project
      ? projectMembers.map((m) => ({
          value: m._id,
          label: m.name,
          searchText: `${m.name} ${m.employeeId}`,
          render: () => (
            <span className="flex min-w-0 items-center gap-2">
              {m.profilePhoto ? (
                <img
                  src={m.profilePhoto}
                  alt=""
                  className="h-5 w-5 shrink-0 rounded-full object-cover"
                />
              ) : (
                <span className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-sky-100 text-[9px] font-semibold text-sky-700 dark:bg-sky-500/20 dark:text-sky-300">
                  {getInitials(m.name)}
                </span>
              )}
              <span className="min-w-0 truncate">
                {m.name}
                {m.employeeId && (
                  <span className="ml-1.5 text-[11px] text-slate-400 dark:text-zinc-500">
                    {m.employeeId}
                  </span>
                )}
              </span>
            </span>
          ),
        }))
      : []),
  ];

  const selectedMember = memberOptions.find(
    (m) => String(m.value) === String(filters.user),
  );

  const statusOptions = filters.project
    ? [
        {
          value: "",
          label: "All statuses",
          render: () => <span>All statuses</span>,
        },
        ...projectStatuses.map((s) => ({
          value: s.key,
          label: s.label,
          searchText: s.label,
          render: () => (
            <span className="flex items-center gap-2">
              <span
                className="h-2.5 w-2.5 shrink-0 rounded-full"
                style={{ backgroundColor: s.color || "#64748b" }}
              />
              <span className="truncate">{s.label}</span>
            </span>
          ),
        })),
      ]
    : [
        {
          value: "",
          label: "All statuses",
          render: () => <span>All statuses</span>,
        },
        ...STATUS_KINDS.map((k) => ({
          value: k.value,
          label: k.label,
          searchText: k.label,
          render: () => (
            <span className="flex items-center gap-2">
              <span
                className="h-2.5 w-2.5 shrink-0 rounded-full"
                style={{ backgroundColor: k.defaultColor }}
              />
              <span className="truncate">{k.label}</span>
            </span>
          ),
        })),
      ];

  const currentStatusVal = filters.project
    ? filters.status
    : filters.statusKind;
  const selectedStatusOpt = statusOptions.find(
    (o) => o.value === currentStatusVal,
  );

  const hasActiveFilters = Boolean(
    filters.user ||
      filters.status ||
      filters.statusKind ||
      filters.priority ||
      filters.search ||
      filters.overdue ||
      filters.showSubtasks ||
      filters.sort !== "due",
  );

  return (
    <div className="rounded-xl border border-slate-200 bg-white p-3.5 shadow-sm dark:border-[#33333a] dark:bg-[#131316]">
      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-12 lg:items-center">
        {/* Search */}
        <div className="sm:col-span-2 lg:col-span-3">
          <Input
            name="task-search"
            // icon={Search}
            isCrossAble
            value={filters.search}
            onChange={(e) =>
              onFilterChange({ search: e.target.value }, { replace: true })
            }
            placeholder="Search tasks..."
            aria-label="Search tasks"
          />
        </div>

        {/* Project */}
        <div className="lg:col-span-3">
          <RichPicker
            ariaLabel="Filter by project"
            searchable
            searchPlaceholder="Search projects..."
            value={filters.project}
            options={projectOptions}
            onSelect={(val) => onFilterChange({ project: val })}
            triggerContent={
              <>
                <FolderKanban className="h-4 w-4 shrink-0 text-slate-400" />
                {selectedProject ? (
                  <span className="flex min-w-0 items-center gap-1.5">
                    <span className="truncate">{selectedProject.name}</span>
                    {selectedProject.code && (
                      <span className="shrink-0 rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold text-slate-600 dark:bg-zinc-800 dark:text-zinc-300">
                        {selectedProject.code}
                      </span>
                    )}
                  </span>
                ) : (
                  <span className="truncate">
                    {projectsLoading ? "Loading projects..." : "All projects"}
                  </span>
                )}
              </>
            }
          />
        </div>

        {/* Member */}
        <div className="lg:col-span-2">
          <RichPicker
            ariaLabel="Filter by member"
            searchable={Boolean(filters.project)}
            searchPlaceholder="Search members..."
            value={filters.user}
            options={memberOptions}
            onSelect={(val) => onFilterChange({ user: val })}
            triggerContent={
              <>
                <Users className="h-4 w-4 shrink-0 text-slate-400" />
                <span className="truncate">
                  {selectedMember?.label || "Everyone"}
                </span>
              </>
            }
          />
        </div>

        {/* Status / Status kind */}
        <div className="lg:col-span-2">
          <RichPicker
            ariaLabel="Filter by status"
            value={currentStatusVal}
            options={statusOptions}
            onSelect={(val) =>
              filters.project
                ? onFilterChange({ status: val, statusKind: "" })
                : onFilterChange({ statusKind: val, status: "" })
            }
            triggerContent={
              selectedStatusOpt ? (
                selectedStatusOpt.render()
              ) : (
                <span>All statuses</span>
              )
            }
          />
        </div>

        {/* Priority */}
        <div className="lg:col-span-2">
          <Select
            name="priority-filter"
            aria-label="Filter by priority"
            searchOption={false}
            isCrossAble
            placeholder="All priorities"
            value={filters.priority}
            options={PRIORITY_OPTIONS}
            onChange={(e) => onFilterChange({ priority: e.target.value })}
          />
        </div>
      </div>

      {/* Second compact row: Overdue toggle, Sort, Clear, Refresh */}
      <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-2.5 dark:border-[#212125]">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            aria-pressed={filters.overdue}
            onClick={() => onFilterChange({ overdue: !filters.overdue })}
            className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition ${
              filters.overdue
                ? "border-red-300 bg-red-50 text-red-700 dark:border-red-500/40 dark:bg-red-500/15 dark:text-red-300"
                : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50 dark:border-[#33333a] dark:bg-[#1b1b1f] dark:text-zinc-300 dark:hover:bg-[#232328]"
            }`}
          >
            <AlertCircle className="h-3.5 w-3.5" />
            Overdue only
          </button>

          <button
            type="button"
            aria-pressed={filters.showSubtasks}
            onClick={() => onFilterChange({ showSubtasks: !filters.showSubtasks })}
            className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition ${
              filters.showSubtasks
                ? "border-blue-300 bg-blue-50 text-blue-700 dark:border-sky-500/40 dark:bg-sky-500/15 dark:text-sky-300"
                : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50 dark:border-[#33333a] dark:bg-[#1b1b1f] dark:text-zinc-300 dark:hover:bg-[#232328]"
            }`}
          >
            <GitBranch className="h-3.5 w-3.5" />
            Show subtasks
          </button>

          {hasActiveFilters && (
            <button
              type="button"
              onClick={onClearFilters}
              className="inline-flex items-center gap-1 rounded-lg px-2 py-1.5 text-xs font-medium text-slate-500 hover:bg-slate-100 hover:text-slate-800 dark:text-zinc-400 dark:hover:bg-[#1e1e23] dark:hover:text-zinc-100"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Reset filters
            </button>
          )}
        </div>

        <div className="flex items-center gap-2">
          <div className="w-40">
            <Select
              name="sort-tasks"
              aria-label="Sort tasks"
              searchOption={false}
              value={filters.sort}
              options={SORT_OPTIONS}
              onChange={(e) => onFilterChange({ sort: e.target.value })}
            />
          </div>

          <Button
            variant="secondary"
            size="sm"
            onClick={onRefresh}
            disabled={loading}
            title="Refresh tasks"
            className="h-[38px]"
          >
            <RefreshCw
              className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`}
            />
            <span className="hidden sm:inline">Refresh</span>
          </Button>
        </div>
      </div>
    </div>
  );
};

export default TaskFilterBar;
