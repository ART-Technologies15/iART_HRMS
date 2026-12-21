import { useCallback, useEffect, useRef, useState } from "react";
import { getMyTaskProjects } from "../api/projectApi";
import { getErrorMessage } from "../helper/apiError";

export function useMyTaskProjects() {
  const [projects, setProjects] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const abortRef = useRef(null);

  const fetchProjects = useCallback(async ({ silent = false } = {}) => {
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    if (!silent) setLoading(true);
    setError("");

    try {
      const res = await getMyTaskProjects({ signal: controller.signal });
      if (res?.success) {
        setProjects(Array.isArray(res.data) ? res.data : []);
      } else {
        setError(res?.message || "Unable to load projects");
      }
    } catch (err) {
      if (err?.name === "CanceledError" || err?.code === "ERR_CANCELED") return;
      setError(getErrorMessage(err, "Unable to load projects"));
    } finally {
      if (abortRef.current === controller) {
        setLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    fetchProjects();
    return () => abortRef.current?.abort();
  }, [fetchProjects]);

  return {
    projects,
    loading,
    error,
    refetch: fetchProjects,
  };
}
