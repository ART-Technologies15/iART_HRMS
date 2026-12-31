import express from "express";
import multer from "multer";
import { z } from "zod";
import {
    getMyTaskProjects,
    getMyTasks,
} from "../../controller/project-management/myTasksController.js";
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
} from "../../controller/project-management/projectController.js";
import {
    getProjectStatuses,
    createProjectStatus,
    updateProjectStatus as updateCustomProjectStatus,
    reorderProjectStatuses,
    deleteProjectStatus,
} from "../../controller/project-management/projectStatusController.js";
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
} from "../../controller/project-management/taskController.js";
import {
    addTaskComment,
    getTaskComments,
    deleteTaskComment,
} from "../../controller/project-management/taskCommentController.js";
import {
    uploadProjectFiles,
    getProjectFiles,
    deleteProjectFile,
} from "../../controller/project-management/projectFileController.js";
import {
    createProjectNote,
    getProjectNotes,
    updateProjectNote,
    deleteProjectNote,
} from "../../controller/project-management/projectNoteController.js";
import {
    getClientProjectUsage,
    getProjectSummary,
} from "../../controller/project-management/projectSummaryController.js";
import { protect, protectAny } from "../../middleware/authMiddleware.js";
import { validate } from "../../middleware/validate.js";
import { objectIdSchema } from "../../validators/project-management/pmCommon.validator.js";
import {
    addProjectMembersSchema,
    createProjectSchema,
    getProjectsSchema,
    projectIdParamSchema,
    removeProjectMemberSchema,
    updateProjectSchema,
    updateProjectStatusSchema,
} from "../../validators/project-management/project.validator.js";
import {
    createStatusSchema,
    deleteStatusSchema,
    getStatusesSchema,
    reorderStatusesSchema,
    updateStatusSchema,
} from "../../validators/project-management/projectStatus.validator.js";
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
} from "../../validators/project-management/task.validator.js";
import {
    addTaskCommentSchema,
    deleteTaskCommentSchema,
    getTaskCommentsSchema,
} from "../../validators/project-management/taskComment.validator.js";

const router = express.Router();

const upload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: 10 * 1024 * 1024 },
});

const clientIdUsageParamSchema = {
    params: z.object({
        clientId: objectIdSchema,
    }),
};

/* ------------------------- READ-ONLY SUMMARY (HRMS) ------------------------- */

router.get("/summary", protect, getProjectSummary);
router.get(
    "/summary/clients/:clientId/usage",
    protect,
    validate(clientIdUsageParamSchema),
    getClientProjectUsage
);

/* ------------------------------ MY TASKS ------------------------------ */

router.get("/my-tasks/projects", protectAny, getMyTaskProjects);
router.get("/my-tasks", protectAny, validate(getMyTasksSchema), getMyTasks);

/* ------------------------------ PROJECTS ------------------------------ */

router.post("/projects", protect, validate(createProjectSchema), createProject);
router.get("/projects", protectAny, validate(getProjectsSchema), getProjects);
router.get("/projects/my", protectAny, getMyProjects); // keep above :projectId
router.get("/projects/:projectId", protectAny, validate(projectIdParamSchema), getProjectById);
router.put("/projects/:projectId", protect, validate(updateProjectSchema), updateProject);
router.patch(
    "/projects/:projectId/status",
    protect,
    validate(updateProjectStatusSchema),
    updateProjectStatus
);
router.delete("/projects/:projectId", protect, validate(projectIdParamSchema), deleteProject);

/* ------------------------- PROJECT MEMBERS ------------------------- */

router.get(
    "/projects/:projectId/members",
    protectAny,
    validate(projectIdParamSchema),
    getProjectMembers
);
router.post(
    "/projects/:projectId/members",
    protect,
    validate(addProjectMembersSchema),
    addProjectMembers
);
router.delete(
    "/projects/:projectId/members/:userId",
    protect,
    validate(removeProjectMemberSchema),
    removeProjectMember
);

/* ------------------------- PROJECT STATUSES ------------------------- */

router.get(
    "/projects/:projectId/statuses",
    protectAny,
    validate(getStatusesSchema),
    getProjectStatuses
);
router.post(
    "/projects/:projectId/statuses",
    protect,
    validate(createStatusSchema),
    createProjectStatus
);
router.put(
    "/projects/:projectId/statuses/reorder",
    protect,
    validate(reorderStatusesSchema),
    reorderProjectStatuses
); // keep above :key
router.patch(
    "/projects/:projectId/statuses/:key",
    protect,
    validate(updateStatusSchema),
    updateCustomProjectStatus
);
router.delete(
    "/projects/:projectId/statuses/:key",
    protect,
    validate(deleteStatusSchema),
    deleteProjectStatus
);

/* -------------------------------- TASKS -------------------------------- */

router.post(
    "/projects/:projectId/tasks",
    protectAny,
    validate(createTaskSchema),
    createTask
);
router.get(
    "/projects/:projectId/tasks",
    protectAny,
    validate(getProjectTasksSchema),
    getProjectTasks
);

router.get("/tasks/:taskId", protectAny, validate(taskIdParamSchema), getTaskById);
router.put("/tasks/:taskId", protectAny, validate(updateTaskSchema), updateTask);
router.patch(
    "/tasks/:taskId/status",
    protectAny,
    validate(updateTaskStatusSchema),
    updateTaskStatus
);
router.post(
    "/tasks/:taskId/toggle-complete",
    protectAny,
    validate(taskIdParamSchema),
    toggleTaskComplete
);
router.delete("/tasks/:taskId", protect, validate(taskIdParamSchema), deleteTask);

router.post(
    "/tasks/:taskId/assignees",
    protectAny,
    validate(assignTaskUsersSchema),
    assignTaskUsers
);
router.delete(
    "/tasks/:taskId/assignees/:userId",
    protectAny,
    validate(unassignTaskUserSchema),
    unassignTaskUser
);
router.get(
    "/tasks/:taskId/activity",
    protectAny,
    validate(getTaskActivitySchema),
    getTaskActivity
);

/* ------------------------------ TASK COMMENTS ------------------------------ */

router.post(
    "/tasks/:taskId/comments",
    protectAny,
    validate(addTaskCommentSchema),
    addTaskComment
);
router.get(
    "/tasks/:taskId/comments",
    protectAny,
    validate(getTaskCommentsSchema),
    getTaskComments
);
router.delete(
    "/tasks/:taskId/comments/:commentId",
    protectAny,
    validate(deleteTaskCommentSchema),
    deleteTaskComment
);

/* ------------------------- PROJECT FILES AND LINKS ------------------------- */

router.post(
    "/projects/:projectId/files",
    protectAny,
    validate(projectIdParamSchema),
    upload.array("files", 10),
    uploadProjectFiles
);
router.get(
    "/projects/:projectId/files",
    protectAny,
    validate(projectIdParamSchema),
    getProjectFiles
);
router.delete(
    "/projects/:projectId/files/:fileId",
    protectAny,
    validate(projectIdParamSchema),
    deleteProjectFile
);

/* ------------------------- PROJECT NOTES ------------------------- */

router.post(
    "/projects/:projectId/notes",
    protect,
    validate(projectIdParamSchema),
    createProjectNote
);
router.get(
    "/projects/:projectId/notes",
    protectAny,
    validate(projectIdParamSchema),
    getProjectNotes
);
router.put(
    "/projects/:projectId/notes/:noteId",
    protect,
    validate(projectIdParamSchema),
    updateProjectNote
);
router.delete(
    "/projects/:projectId/notes/:noteId",
    protect,
    validate(projectIdParamSchema),
    deleteProjectNote
);

export default router;
