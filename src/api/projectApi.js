import axiosInstance from "./axiosInstance";

const compactParams = (raw = {}) => {
  const cleaned = {};
  Object.entries(raw).forEach(([key, value]) => {
    if (value === undefined || value === null || value === "") return;
    if (typeof value === "boolean") {
      if (value) cleaned[key] = "true";
      return;
    }
    cleaned[key] = value;
  });
  return cleaned;
};

/* ------------------------------------------
   PROJECTS
------------------------------------------ */

/** POST /projects — create project (admin/hr) */
export const createProject = async (data) => {
  const res = await axiosInstance.post("/project/projects", data);
  return res.data;
};

/** GET /projects — list projects (paginated + filters) */
export const getProjects = async (
  { page = 1, limit = 10, status = "", priority = "", department = "", search = "" } = {},
  config = {},
) => {
  const res = await axiosInstance.get("/project/projects", {
    ...config,
    params: compactParams({ page, limit, status, priority, department, search }),
  });
  return res.data;
};

/** GET /projects/my — projects for the logged-in user */
export const getMyProjects = async (config = {}) => {
  const res = await axiosInstance.get("/project/projects/my", config);
  return res.data;
};

/** GET /projects/:projectId */
export const getProjectById = async (projectId, config = {}) => {
  const res = await axiosInstance.get(`/project/projects/${projectId}`, config);
  return res.data;
};

/** PUT /projects/:projectId */
export const updateProject = async (projectId, data) => {
  const res = await axiosInstance.put(`/project/projects/${projectId}`, data);
  return res.data;
};

/** PATCH /projects/:projectId/status — body: { status, remark? } */
export const updateProjectLifecycleStatus = async (projectId, data) => {
  const res = await axiosInstance.patch(
    `/project/projects/${projectId}/status`,
    data,
  );
  return res.data;
};

/** DELETE /projects/:projectId — soft delete / archive */
export const deleteProject = async (projectId) => {
  const res = await axiosInstance.delete(`/project/projects/${projectId}`);
  return res.data;
};

/* ------------------------------------------
   PROJECT MEMBERS
------------------------------------------ */

/** GET /projects/:projectId/members */
export const getProjectMembers = async (projectId, config = {}) => {
  const res = await axiosInstance.get(
    `/project/projects/${projectId}/members`,
    config,
  );
  return res.data;
};

/** POST /projects/:projectId/members — body: { userIds: [], role? } */
export const addProjectMembers = async (projectId, data) => {
  const res = await axiosInstance.post(
    `/project/projects/${projectId}/members`,
    data,
  );
  return res.data;
};

/** DELETE /projects/:projectId/members/:userId */
export const removeProjectMember = async (projectId, userId) => {
  const res = await axiosInstance.delete(
    `/project/projects/${projectId}/members/${userId}`,
  );
  return res.data;
};

/* ------------------------------------------
   MY TASKS & PROJECT CUSTOM STATUSES
------------------------------------------ */

/** GET /my-tasks/projects — accessible projects with aggregated task counts */
export const getMyTaskProjects = async (config = {}) => {
  const res = await axiosInstance.get("/project/my-tasks/projects", config);
  return res.data;
};

/** GET /my-tasks — primary task feed across accessible projects */
export const getMyTasks = async (params = {}, config = {}) => {
  const {
    project,
    user,
    status,
    statusKind,
    priority,
    search,
    dueFrom,
    dueTo,
    overdue,
    topLevel,
    parentTask,
    section,
    sort,
    page,
    limit,
  } = params;

  const res = await axiosInstance.get("/project/my-tasks", {
    ...config,
    params: compactParams({
      project,
      user,
      status,
      statusKind,
      priority,
      search,
      dueFrom,
      dueTo,
      overdue,
      topLevel,
      parentTask,
      section,
      sort,
      page,
      limit,
    }),
  });
  return res.data;
};

/** GET /projects/:projectId/statuses */
export const getProjectStatuses = async (
  projectId,
  { includeRemoved = false } = {},
  config = {},
) => {
  const res = await axiosInstance.get(
    `/project/projects/${projectId}/statuses`,
    {
      ...config,
      params: compactParams({ includeRemoved }),
    },
  );
  return res.data;
};

/** POST /projects/:projectId/statuses — body: { label, kind?, color? } */
export const createProjectStatus = async (projectId, data) => {
  const res = await axiosInstance.post(
    `/project/projects/${projectId}/statuses`,
    data,
  );
  return res.data;
};

/** PATCH /projects/:projectId/statuses/:key — body: { label?, color? } */
export const updateProjectStatus = async (projectId, key, data) => {
  const res = await axiosInstance.patch(
    `/project/projects/${projectId}/statuses/${key}`,
    data,
  );
  return res.data;
};

/** PUT /projects/:projectId/statuses/reorder — body: { keys } */
export const reorderProjectStatuses = async (projectId, keys) => {
  const res = await axiosInstance.put(
    `/project/projects/${projectId}/statuses/reorder`,
    { keys },
  );
  return res.data;
};

/** DELETE /projects/:projectId/statuses/:key */
export const removeProjectStatus = async (projectId, key) => {
  const res = await axiosInstance.delete(
    `/project/projects/${projectId}/statuses/${key}`,
  );
  return res.data;
};

/* ------------------------------------------
   TASKS (under a project)
------------------------------------------ */

/** POST /projects/:projectId/tasks */
export const createTask = async (projectId, data) => {
  const res = await axiosInstance.post(
    `/project/projects/${projectId}/tasks`,
    data,
  );
  return res.data;
};

/** GET /projects/:projectId/tasks */
export const getProjectTasks = async (projectId, params = {}, config = {}) => {
  const res = await axiosInstance.get(
    `/project/projects/${projectId}/tasks`,
    {
      ...config,
      params: compactParams(params),
    },
  );
  return res.data;
};

/* ------------------------------------------
   TASKS (standalone)
------------------------------------------ */

/** GET /tasks/:taskId */
export const getTaskById = async (taskId, config = {}) => {
  const res = await axiosInstance.get(`/project/tasks/${taskId}`, config);
  return res.data;
};

/** PUT /tasks/:taskId */
export const updateTask = async (taskId, data) => {
  const res = await axiosInstance.put(`/project/tasks/${taskId}`, data);
  return res.data;
};

/** PATCH /tasks/:taskId/status — body: { status, remark? } */
export const updateTaskStatus = async (taskId, { status, remark } = {}) => {
  const res = await axiosInstance.patch(`/project/tasks/${taskId}/status`, {
    status,
    ...(remark ? { remark } : {}),
  });
  return res.data;
};

/** POST /tasks/:taskId/toggle-complete */
export const toggleTaskComplete = async (taskId) => {
  const res = await axiosInstance.post(`/project/tasks/${taskId}/toggle-complete`);
  return res.data;
};

/** DELETE /tasks/:taskId — soft delete / archive */
export const deleteTask = async (taskId) => {
  const res = await axiosInstance.delete(`/project/tasks/${taskId}`);
  return res.data;
};

/** GET /tasks/:taskId/activity */
export const getTaskActivity = async (
  taskId,
  { page = 1, limit = 20 } = {},
  config = {},
) => {
  const res = await axiosInstance.get(`/project/tasks/${taskId}/activity`, {
    ...config,
    params: compactParams({ page, limit }),
  });
  return res.data;
};

/* ------------------------------------------
   TASK ASSIGNMENTS
------------------------------------------ */

/** POST /tasks/:taskId/assignees — body: { userIds: [] } */
export const assignTaskUsers = async (taskId, { userIds } = {}) => {
  const res = await axiosInstance.post(`/project/tasks/${taskId}/assignees`, {
    userIds,
  });
  return res.data;
};

/** DELETE /tasks/:taskId/assignees/:userId */
export const unassignTaskUser = async (taskId, userId) => {
  const res = await axiosInstance.delete(
    `/project/tasks/${taskId}/assignees/${userId}`,
  );
  return res.data;
};

/* ------------------------------------------
   TASK COMMENTS
------------------------------------------ */

/** GET /tasks/:taskId/comments — paginated, newest first */
export const getTaskComments = async (
  taskId,
  { page = 1, limit = 20 } = {},
  config = {},
) => {
  const res = await axiosInstance.get(`/project/tasks/${taskId}/comments`, {
    ...config,
    params: { page, limit },
  });
  return res.data;
};

/** POST /tasks/:taskId/comments — body: { message } */
export const addTaskComment = async (taskId, data) => {
  const res = await axiosInstance.post(`/project/tasks/${taskId}/comments`, data);
  return res.data;
};

/** DELETE /tasks/:taskId/comments/:commentId */
export const deleteTaskComment = async (taskId, commentId) => {
  const res = await axiosInstance.delete(
    `/project/tasks/${taskId}/comments/${commentId}`,
  );
  return res.data;
};

/* ------------------------------------------
   PROJECT FILES & LINKS
------------------------------------------ */

/** POST /projects/:projectId/files — multipart: files[], optional taskId, category, description */
export const uploadProjectFiles = async (projectId, files, extra = {}) => {
  const formData = new FormData();
  files.forEach((f) => formData.append("files", f));
  Object.entries(extra).forEach(([k, v]) => v && formData.append(k, v));
  const res = await axiosInstance.post(
    `/project/projects/${projectId}/files`,
    formData,
  );
  return res.data;
};

/** POST /projects/:projectId/files — JSON: { url, name?, taskId?, category?, description? } */
export const addProjectLink = async (projectId, data) => {
  const res = await axiosInstance.post(`/project/projects/${projectId}/files`, data);
  return res.data;
};

/** GET /projects/:projectId/files — type: "file" | "link" */
export const getProjectFiles = async (
  projectId,
  { page = 1, limit = 20, task = "", category = "", search = "", type = "" } = {},
) => {
  const res = await axiosInstance.get(`/project/projects/${projectId}/files`, {
    params: {
      page,
      limit,
      ...(task && { task }),
      ...(category && { category }),
      ...(search && { search }),
      ...(type && { type }),
    },
  });
  return res.data;
};

/** DELETE /projects/:projectId/files/:fileId — works for files and links */
export const deleteProjectFile = async (projectId, fileId) => {
  const res = await axiosInstance.delete(
    `/project/projects/${projectId}/files/${fileId}`,
  );
  return res.data;
};

/* ------------------------------------------
   PROJECT NOTES (private to the logged-in user)
------------------------------------------ */

/** POST /project/projects/:projectId/notes — body: { title?, content, taskId?, isPinned? } */
export const createProjectNote = async (projectId, data) => {
  const res = await axiosInstance.post(`/project/projects/${projectId}/notes`, data);
  return res.data;
};

/** GET /project/projects/:projectId/notes — task: id | "none", pinned: true */
export const getProjectNotes = async (
  projectId,
  { page = 1, limit = 20, task = "", pinned = false, search = "" } = {},
) => {
  const res = await axiosInstance.get(`/project/projects/${projectId}/notes`, {
    params: {
      page,
      limit,
      ...(task && { task }),
      ...(pinned && { pinned: "true" }),
      ...(search && { search }),
    },
  });
  return res.data;
};

/** PUT /project/projects/:projectId/notes/:noteId — body: { title?, content?, isPinned?, taskId? (null clears) } */
export const updateProjectNote = async (projectId, noteId, data) => {
  const res = await axiosInstance.put(
    `/project/projects/${projectId}/notes/${noteId}`,
    data,
  );
  return res.data;
};

/** DELETE /project/projects/:projectId/notes/:noteId */
export const deleteProjectNote = async (projectId, noteId) => {
  const res = await axiosInstance.delete(
    `/project/projects/${projectId}/notes/${noteId}`,
  );
  return res.data;
};
