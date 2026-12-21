import { useMemo, useState } from "react";
import { Check, Search, X } from "lucide-react";
import { getInitials } from "../../constants/taskConstants";

const MAX_RENDERED_ITEMS = 60;

/**
 * Searchable multi-select member list with virtual-lite capping (60 items)
 * so large "all employees" projects stay responsive.
 */
const MemberMultiPicker = ({
  label = "Assignees",
  members = [],
  selectedIds = [],
  onChange,
  loading = false,
  disabled = false,
  error = "",
  emptyMessage = "No project members found.",
  maxHeightClass = "max-h-48",
}) => {
  const [search, setSearch] = useState("");

  const selectedSet = useMemo(
    () => new Set((selectedIds || []).map(String)),
    [selectedIds],
  );

  const memberById = useMemo(() => {
    const map = new Map();
    members.forEach((m) => {
      if (m?._id) map.set(String(m._id), m);
    });
    return map;
  }, [members]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return members;
    return members.filter((m) =>
      `${m.name || ""} ${m.employeeId || ""} ${m.department || ""} ${m.designation || ""}`
        .toLowerCase()
        .includes(q),
    );
  }, [members, search]);

  const visible = filtered.slice(0, MAX_RENDERED_ITEMS);
  const hasMore = filtered.length > MAX_RENDERED_ITEMS;

  const toggleId = (id) => {
    if (disabled) return;
    const strId = String(id);
    const next = selectedSet.has(strId)
      ? selectedIds.filter((x) => String(x) !== strId)
      : [...selectedIds, strId];
    onChange?.(next);
  };

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-2">
        <span className="label mb-0">{label}</span>
        <span className="text-xs text-slate-500 dark:text-zinc-400">
          {selectedIds.length} selected
        </span>
      </div>

      {selectedIds.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {selectedIds.map((id) => {
            const person = memberById.get(String(id));
            const name = person?.name || "Selected member";
            return (
              <span
                key={id}
                className="inline-flex max-w-full items-center gap-1 rounded-full bg-blue-50 px-2.5 py-1 text-xs font-medium text-blue-700 dark:bg-sky-500/15 dark:text-sky-300"
              >
                <span className="max-w-[180px] truncate">{name}</span>
                {!disabled && (
                  <button
                    type="button"
                    onClick={() => toggleId(id)}
                    aria-label={`Remove ${name}`}
                    className="rounded-full p-0.5 hover:bg-blue-100 dark:hover:bg-sky-500/30"
                  >
                    <X className="h-3 w-3" />
                  </button>
                )}
              </span>
            );
          })}
        </div>
      )}

      <div className="overflow-hidden rounded-lg border border-slate-200 bg-white dark:border-[#33333a] dark:bg-[#131316]">
        <div className="relative border-b border-slate-100 dark:border-[#27272c]">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
          <input
            type="search"
            value={search}
            disabled={disabled}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by name, ID, or department..."
            className="w-full bg-transparent py-2 pl-8 pr-3 text-sm text-slate-800 outline-none placeholder:text-slate-400 dark:text-zinc-100 dark:placeholder:text-zinc-500"
          />
        </div>

        <div className={`${maxHeightClass} overflow-y-auto p-1`}>
          {loading ? (
            <p className="px-3 py-4 text-center text-xs text-slate-400 dark:text-zinc-500">
              Loading members...
            </p>
          ) : visible.length === 0 ? (
            <p className="px-3 py-4 text-center text-xs text-slate-400 dark:text-zinc-500">
              {emptyMessage}
            </p>
          ) : (
            visible.map((member) => {
              const checked = selectedSet.has(String(member._id));
              return (
                <button
                  key={member._id}
                  type="button"
                  disabled={disabled}
                  onClick={() => toggleId(member._id)}
                  className={`flex w-full items-center gap-2.5 rounded-md px-2.5 py-2 text-left transition ${
                    checked
                      ? "bg-blue-50/70 dark:bg-sky-500/15"
                      : "hover:bg-slate-50 dark:hover:bg-[#1e1e23]"
                  }`}
                >
                  <span
                    className={`flex h-4 w-4 shrink-0 items-center justify-center rounded border ${
                      checked
                        ? "border-[#4EA3F7] bg-[#4EA3F7] text-white dark:border-sky-400 dark:bg-sky-500"
                        : "border-slate-300 bg-white text-transparent dark:border-zinc-600 dark:bg-[#1b1b1f]"
                    }`}
                  >
                    <Check className="h-3 w-3" strokeWidth={3} />
                  </span>

                  {member.profilePhoto ? (
                    <img
                      src={member.profilePhoto}
                      alt=""
                      className="h-6 w-6 shrink-0 rounded-full object-cover"
                    />
                  ) : (
                    <span className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-sky-100 text-[10px] font-semibold text-sky-700 dark:bg-sky-500/20 dark:text-sky-300">
                      {getInitials(member.name)}
                    </span>
                  )}

                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium text-slate-800 dark:text-zinc-100">
                      {member.name}
                    </span>
                    <span className="block truncate text-[11px] text-slate-500 dark:text-zinc-400">
                      {[member.employeeId, member.designation || member.department]
                        .filter(Boolean)
                        .join(" · ")}
                    </span>
                  </span>
                </button>
              );
            })
          )}
          {hasMore && (
            <p className="px-3 py-1.5 text-center text-[11px] text-slate-400 dark:text-zinc-500">
              Showing first {MAX_RENDERED_ITEMS} of {filtered.length} — type to
              narrow search
            </p>
          )}
        </div>
      </div>

      {error && <p className="text-xs text-error-600">{error}</p>}
    </div>
  );
};

export default MemberMultiPicker;
