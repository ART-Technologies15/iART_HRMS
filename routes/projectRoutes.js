import express from "express";
import multer from "multer";
import {
    getMyTaskProjects,
    getMyTasks,
} from "../controller/myTasksController.js";
import {
    createProject,
    getProjects,
    getMyProjects,
    getProjectById,
    updateProject,
    updateProjectStatus,
    deleteProject,
    getProjectMembers,
    addProjectMembers,
    removeProjectMember,
} from "../controller/projectController.js";
import {
    getProjectStatuses,
    createProjectStatus,
    updateProjectStatus as updateCustomProjectStatus,
    reorderProjectStatuses,
    deleteProjectStatus,
} from "../controller/projectStatusController.js";
import {
    createTask,
    getProjectTasks,
    getTaskById,
    updateTask,
    updateTaskStatus,
    toggleTaskComplete,
    deleteTask,
    assignTaskUsers,
    unassignTaskUser,
    getTaskActivity,
} from "../controller/taskController.js";
import {
    addTaskComment,
    getTaskComments,
    deleteTaskComment,
} from "../controller/taskCommentController.js";
import {
    uploadProjectFiles,
    getProjectFiles,
    deleteProjectFile,
} from "../controller/projectFileController.js";
import {
    createProjectNote,
    getProjectNotes,
    updateProjectNote,
    deleteProjectNote,
} from "../controller/projectNoteController.js";
import { protect } from "../middleware/authMiddleware.js";
import { validate } from "../middleware/validate.js";
import {
    addProjectMembersSchema,
    createProjectSchema,
    getProjectsSchema,
    projectIdParamSchema,
    removeProjectMemberSchema,
    updateProjectSchema,
    updateProjectStatusSchema,
} from "../validators/project.validator.js";
import {
    createStatusSchema,
    deleteStatusSchema,
    getStatusesSchema,
    reorderStatusesSchema,
    updateStatusSchema,
} from "../validators/projectStatus.validator.js";
import {
    assignTaskUsersSchema,
    createTaskSchema,
    getMyTasksSchema,
    getProjectTasksSchema,
    getTaskActivitySchema,
    taskIdParamSchema,
    unassignTaskUserSchema,
    updateTaskSchema,
    updateTaskStatusSchema,
} from "../validators/task.validator.js";
import {
    addTaskCommentSchema,
    deleteTaskCommentSchema,
    getTaskCommentsSchema,
} from "../validators/taskComment.validator.js";

const router = express.Router();

const upload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: 10 * 1024 * 1024 },
});

router.use(protect);

/* ------------------------------ MY TASKS ------------------------------ */

router.get("/my-tasks/projects", getMyTaskProjects);
router.get("/my-tasks", validate(getMyTasksSchema), getMyTasks);

/* ------------------------------ PROJECTS ------------------------------ */

router.post("/projects", validate(createProjectSchema), createProject);
router.get("/projects", validate(getProjectsSchema), getProjects);
router.get("/projects/my", getMyProjects); // keep above :projectId
router.get("/projects/:projectId", validate(projectIdParamSchema), getProjectById);
router.put("/projects/:projectId", validate(updateProjectSchema), updateProject);
router.patch(
    "/projects/:projectId/status",
    validate(updateProjectStatusSchema),
    updateProjectStatus
);
router.delete("/projects/:projectId", validate(projectIdParamSchema), deleteProject);

/* ------------------------- PROJECT MEMBERS ------------------------- */

router.get(
    "/projects/:projectId/members",
    validate(projectIdParamSchema),
    getProjectMembers
);
router.post(
    "/projects/:projectId/members",
    validate(addProjectMembersSchema),
    addProjectMembers
);
router.delete(
    "/projects/:projectId/members/:userId",
    validate(removeProjectMemberSchema),
    removeProjectMember
);

/* ------------------------- PROJECT STATUSES ------------------------- */

router.get(
    "/projects/:projectId/statuses",
    validate(getStatusesSchema),
    getProjectStatuses
);
router.post(
    "/projects/:projectId/statuses",
    validate(createStatusSchema),
    createProjectStatus
);
router.put(
    "/projects/:projectId/statuses/reorder",
    validate(reorderStatusesSchema),
    reorderProjectStatuses
); // keep above :key
router.patch(
    "/projects/:projectId/statuses/:key",
    validate(updateStatusSchema),
    updateCustomProjectStatus
);
router.delete(
    "/projects/:projectId/statuses/:key",
    validate(deleteStatusSchema),
    deleteProjectStatus
);

/* -------------------------------- TASKS -------------------------------- */

router.post(
    "/projects/:projectId/tasks",
    validate(createTaskSchema),
    createTask
);
router.get(
    "/projects/:projectId/tasks",
    validate(getProjectTasksSchema),
    getProjectTasks
);

router.get("/tasks/:taskId", validate(taskIdParamSchema), getTaskById);
router.put("/tasks/:taskId", validate(updateTaskSchema), updateTask);
router.patch(
    "/tasks/:taskId/status",
    validate(updateTaskStatusSchema),
    updateTaskStatus
);
router.post(
    "/tasks/:taskId/toggle-complete",
    validate(taskIdParamSchema),
    toggleTaskComplete
);
router.delete("/tasks/:taskId", validate(taskIdParamSchema), deleteTask);

router.post(
    "/tasks/:taskId/assignees",
    validate(assignTaskUsersSchema),
    assignTaskUsers
);
router.delete(
    "/tasks/:taskId/assignees/:userId",
    validate(unassignTaskUserSchema),
    unassignTaskUser
);
router.get(
    "/tasks/:taskId/activity",
    validate(getTaskActivitySchema),
    getTaskActivity
);

/* ------------------------------ TASK COMMENTS ------------------------------ */

router.post(
    "/tasks/:taskId/comments",
    validate(addTaskCommentSchema),
    addTaskComment
);
router.get(
    "/tasks/:taskId/comments",
    validate(getTaskCommentsSchema),
    getTaskComments
);
router.delete(
    "/tasks/:taskId/comments/:commentId",
    validate(deleteTaskCommentSchema),
    deleteTaskComment
);

/* ------------------------- PROJECT FILES AND LINKS ------------------------- */

router.post(
    "/projects/:projectId/files",
    validate(projectIdParamSchema),
    upload.array("files", 10),
    uploadProjectFiles
);
router.get(
    "/projects/:projectId/files",
    validate(projectIdParamSchema),
    getProjectFiles
);
router.delete(
    "/projects/:projectId/files/:fileId",
    validate(projectIdParamSchema),
    deleteProjectFile
);

/* ------------------------- PROJECT NOTES ------------------------- */

router.post(
    "/projects/:projectId/notes",
    validate(projectIdParamSchema),
    createProjectNote
);
router.get(
    "/projects/:projectId/notes",
    validate(projectIdParamSchema),
    getProjectNotes
);
router.put(
    "/projects/:projectId/notes/:noteId",
    validate(projectIdParamSchema),
    updateProjectNote
);
router.delete(
    "/projects/:projectId/notes/:noteId",
    validate(projectIdParamSchema),
    deleteProjectNote
);

export default router;
