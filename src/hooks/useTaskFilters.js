import { useCallback, useMemo } from "react";
import { useSearchParams } from "react-router-dom";

const FILTER_KEYS = [
  "project",
  "user",
  "status",
  "statusKind",
  "priority",
  "search",
  "overdue",
  "showSubtasks",
  "sort",
  "view",
  "page",
  "task",
];

/**
 * URL-synced task filters so refresh, browser back/forward, and deep links work.
 * Changing `project` resets `user`, `status`, and `page` (and switches back to
 * list view when clearing `project` since Board requires a project).
 */
export function useTaskFilters() {
  const [searchParams, setSearchParams] = useSearchParams();

  const filters = useMemo(() => {
    const project = searchParams.get("project") || "";
    const rawView = searchParams.get("view") || "list";
    const view = rawView === "board" && project ? "board" : "list";
    const rawPage = parseInt(searchParams.get("page") || "1", 10);
    const page = Number.isFinite(rawPage) && rawPage >= 1 ? rawPage : 1;

    return {
      project,
      user: project || searchParams.get("user") === "me" ? searchParams.get("user") || "" : "",
      status: project ? searchParams.get("status") || "" : "",
      statusKind: searchParams.get("statusKind") || "",
      priority: searchParams.get("priority") || "",
      search: searchParams.get("search") || "",
      overdue: searchParams.get("overdue") === "true",
      showSubtasks: searchParams.get("showSubtasks") === "true",
      sort: searchParams.get("sort") || "due",
      view,
      page,
      task: searchParams.get("task") || "",
    };
  }, [searchParams]);

  const updateFilters = useCallback(
    (patch, { replace = false } = {}) => {
      setSearchParams(
        (prev) => {
          const next = new URLSearchParams(prev);

          const applyEntry = (key, val) => {
            if (
              val === undefined ||
              val === null ||
              val === "" ||
              val === false ||
              (key === "page" && Number(val) <= 1) ||
              (key === "sort" && val === "due") ||
              (key === "view" && val === "list")
            ) {
              next.delete(key);
            } else {
              next.set(key, String(val));
            }
          };

          Object.entries(patch).forEach(([key, val]) => {
            if (!FILTER_KEYS.includes(key)) return;
            applyEntry(key, val);
          });

          if ("project" in patch) {
            const nextProject = patch.project || "";
            if (!nextProject) {
              next.delete("status");
              if (next.get("user") && next.get("user") !== "me") {
                next.delete("user");
              }
              if (next.get("view") === "board") {
                next.delete("view");
              }
            } else if (nextProject !== (prev.get("project") || "")) {
              next.delete("user");
              next.delete("status");
            }
            next.delete("page");
          }

          if ("status" in patch && patch.status) {
            next.delete("statusKind");
          }
          if ("statusKind" in patch && patch.statusKind) {
            next.delete("status");
          }

          const filterMutated = [
            "user",
            "status",
            "statusKind",
            "priority",
            "search",
            "overdue",
            "showSubtasks",
            "sort",
          ].some((k) => k in patch);
          if (filterMutated && !("page" in patch)) {
            next.delete("page");
          }

          return next;
        },
        { replace },
      );
    },
    [setSearchParams],
  );

  const clearFilters = useCallback(() => {
    setSearchParams((prev) => {
      const next = new URLSearchParams();
      const view = prev.get("view");
      const project = prev.get("project");
      if (project) next.set("project", project);
      if (project && view === "board") next.set("view", "board");
      return next;
    });
  }, [setSearchParams]);

  return { filters, updateFilters, clearFilters };
}
