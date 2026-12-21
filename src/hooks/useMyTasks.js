import { useCallback, useEffect, useRef, useState } from "react";
import { getMyTasks, getProjectStatuses } from "../api/projectApi";
import {
  BOARD_FETCH_LIMIT,
  DEFAULT_PAGE_SIZE,
  SEARCH_DEBOUNCE_MS,
} from "../constants/taskConstants";
import { getErrorMessage } from "../helper/apiError";

const EMPTY_SUMMARY = {
  byKind: { backlog: 0, open: 0, in_progress: 0, done: 0, cancelled: 0 },
  overdue: 0,
};

export function useMyTasks(filters) {
  const [tasks, setTasks] = useState([]);
  const [total, setTotal] = useState(0);
  const [pages, setPages] = useState(1);
  const [summary, setSummary] = useState(EMPTY_SUMMARY);
  const [meta, setMeta] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [debouncedSearch, setDebouncedSearch] = useState(filters.search || "");
  const abortRef = useRef(null);
  const statusCacheRef = useRef(new Map());

  useEffect(() => {
    const raw = (filters.search || "").trim();
    if (!raw) {
      setDebouncedSearch("");
      return undefined;
    }
    const timer = setTimeout(() => setDebouncedSearch(raw), SEARCH_DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [filters.search]);

  const isBoard = filters.view === "board" && Boolean(filters.project);
  const limit = isBoard ? BOARD_FETCH_LIMIT : DEFAULT_PAGE_SIZE;
  const page = isBoard ? 1 : filters.page || 1;

  const fetchTasks = useCallback(
    async ({ silent = false } = {}) => {
      abortRef.current?.abort();
      const controller = new AbortController();
      abortRef.current = controller;

      if (!silent) setLoading(true);
      setError("");

      try {
        const res = await getMyTasks(
          {
            project: filters.project || undefined,
            user: filters.user || undefined,
            status: filters.project ? filters.status || undefined : undefined,
            statusKind: !filters.project || !filters.status
              ? filters.statusKind || undefined
              : undefined,
            priority: filters.priority || undefined,
            search: debouncedSearch || undefined,
            overdue: filters.overdue || undefined,
            topLevel: filters.showSubtasks ? undefined : true,
            sort: filters.sort || "due",
            page,
            limit,
          },
          { signal: controller.signal },
        );

        if (res?.success) {
          const data = res.data || {};
          setTasks(Array.isArray(data.tasks) ? data.tasks : []);
          setTotal(Number(data.total ?? 0));
          setPages(Math.max(1, Number(data.pages ?? 1)));
          setSummary(data.summary || EMPTY_SUMMARY);
          setMeta(data.meta || null);

          if (filters.project && Array.isArray(data.meta?.statuses)) {
            statusCacheRef.current.set(filters.project, data.meta.statuses);
          }
        } else {
          setError(res?.message || "Unable to load tasks");
        }
      } catch (err) {
        if (err?.name === "CanceledError" || err?.code === "ERR_CANCELED") {
          return;
        }
        setError(getErrorMessage(err, "Unable to load tasks"));
      } finally {
        if (abortRef.current === controller) {
          setLoading(false);
        }
      }
    },
    [
      filters.project,
      filters.user,
      filters.status,
      filters.statusKind,
      filters.priority,
      filters.overdue,
      filters.showSubtasks,
      filters.sort,
      debouncedSearch,
      page,
      limit,
    ],
  );

  useEffect(() => {
    fetchTasks();
    return () => abortRef.current?.abort();
  }, [fetchTasks]);

  const patchTask = useCallback((taskId, partialOrUpdater) => {
    setTasks((prev) =>
      prev.map((task) => {
        if (task._id !== taskId) return task;
        const patch =
          typeof partialOrUpdater === "function"
            ? partialOrUpdater(task)
            : partialOrUpdater;
        return { ...task, ...patch };
      }),
    );
  }, []);

  const removeTask = useCallback((taskId) => {
    setTasks((prev) => prev.filter((task) => task._id !== taskId));
    setTotal((prev) => Math.max(0, prev - 1));
  }, []);

  const getStatusesForProject = useCallback(async (projectId, { force = false } = {}) => {
    if (!projectId) return [];
    if (!force && statusCacheRef.current.has(projectId)) {
      return statusCacheRef.current.get(projectId);
    }
    const res = await getProjectStatuses(projectId);
    const list = Array.isArray(res?.data?.statuses) ? res.data.statuses : [];
    statusCacheRef.current.set(projectId, list);
    return list;
  }, []);

  const invalidateProjectStatusCache = useCallback((projectId) => {
    if (projectId) statusCacheRef.current.delete(projectId);
    else statusCacheRef.current.clear();
  }, []);

  return {
    tasks,
    setTasks,
    total,
    pages,
    page,
    limit,
    summary,
    meta,
    loading,
    error,
    refetch: fetchTasks,
    patchTask,
    removeTask,
    getStatusesForProject,
    invalidateProjectStatusCache,
  };
}
