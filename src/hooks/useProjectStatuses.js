import { useCallback, useEffect, useMemo, useState } from "react";
import {
  createProjectStatus,
  getProjectStatuses,
  removeProjectStatus,
  reorderProjectStatuses,
  updateProjectStatus,
} from "../api/projectApi";
import { getErrorMessage } from "../helper/apiError";

export function useProjectStatuses(
  projectId,
  { includeRemoved = false, enabled = true } = {},
) {
  const [statuses, setStatuses] = useState([]);
  const [canManage, setCanManage] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const fetchStatuses = useCallback(async () => {
    if (!projectId || !enabled) {
      setStatuses([]);
      setCanManage(false);
      return;
    }

    setLoading(true);
    setError("");
    try {
      const res = await getProjectStatuses(projectId, { includeRemoved });
      if (res?.success) {
        const data = res.data || {};
        setStatuses(Array.isArray(data.statuses) ? data.statuses : []);
        setCanManage(Boolean(data.canManage));
      } else {
        setError(res?.message || "Unable to load statuses");
      }
    } catch (err) {
      setError(getErrorMessage(err, "Unable to load statuses"));
    } finally {
      setLoading(false);
    }
  }, [projectId, includeRemoved, enabled]);

  useEffect(() => {
    fetchStatuses();
  }, [fetchStatuses]);

  const activeStatuses = useMemo(
    () =>
      statuses
        .filter((s) => s.isActive !== false)
        .sort((a, b) => (a.order ?? 0) - (b.order ?? 0)),
    [statuses],
  );

  const removedStatuses = useMemo(
    () => statuses.filter((s) => s.isActive === false),
    [statuses],
  );

  const addStatus = useCallback(
    async (payload) => {
      const res = await createProjectStatus(projectId, payload);
      await fetchStatuses();
      return res;
    },
    [projectId, fetchStatuses],
  );

  const editStatus = useCallback(
    async (key, payload) => {
      const res = await updateProjectStatus(projectId, key, payload);
      await fetchStatuses();
      return res;
    },
    [projectId, fetchStatuses],
  );

  const reorderStatuses = useCallback(
    async (keys) => {
      const res = await reorderProjectStatuses(projectId, keys);
      await fetchStatuses();
      return res;
    },
    [projectId, fetchStatuses],
  );

  const deleteStatus = useCallback(
    async (key) => {
      const res = await removeProjectStatus(projectId, key);
      await fetchStatuses();
      return res;
    },
    [projectId, fetchStatuses],
  );

  return {
    statuses,
    activeStatuses,
    removedStatuses,
    canManage,
    loading,
    error,
    refetch: fetchStatuses,
    addStatus,
    editStatus,
    reorderStatuses,
    deleteStatus,
  };
}
