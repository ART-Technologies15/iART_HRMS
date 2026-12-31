import * as activityService from "../../services/project-management/activity.service.js";
import * as myTasksService from "../../services/project-management/myTasks.service.js";
import * as taskService from "../../services/project-management/task.service.js";
import * as taskAssignmentService from "../../services/project-management/taskAssignment.service.js";
import { ok } from "../../utils/apiResponse.js";
import { asyncHandler } from "../../utils/asyncHandler.js";

/**
 * POST /projects/:projectId/tasks
 */
export const createTask = asyncHandler(async (req, res) => {
    const { projectId } = req.validated.params;
    const task = await taskService.createTask(projectId, req.user, req.validated.body);
    return ok(res, task, "Task created", 201);
});

/**
 * GET /projects/:projectId/tasks
 */
export const getProjectTasks = asyncHandler(async (req, res) => {
    const { projectId } = req.validated.params;
    const data = await myTasksService.queryTasks(req.user, {
        ...req.validated.query,
        project: projectId,
    });
    return ok(res, data, "Project tasks retrieved");
});

/**
 * GET /tasks/:taskId
 */
export const getTaskById = asyncHandler(async (req, res) => {
    const { taskId } = req.validated.params;
    const data = await taskService.getTaskById(taskId, req.user);
    return ok(res, data, "Task retrieved");
});

/**
 * PUT /tasks/:taskId
 */
export const updateTask = asyncHandler(async (req, res) => {
    const { taskId } = req.validated.params;
    const task = await taskService.updateTask(taskId, req.user, req.validated.body);
    return ok(res, task, "Task updated");
});

/**
 * PATCH /tasks/:taskId/status
 */
export const updateTaskStatus = asyncHandler(async (req, res) => {
    const { taskId } = req.validated.params;
    const result = await taskService.updateTaskStatus(
        taskId,
        req.user,
        req.validated.body
    );
    return ok(res, result, "Task status updated");
});

/**
 * POST /tasks/:taskId/toggle-complete
 */
export const toggleTaskComplete = asyncHandler(async (req, res) => {
    const { taskId } = req.validated.params;
    const result = await taskService.toggleTaskComplete(taskId, req.user);
    return ok(res, result, "Task completion toggled");
});

/**
 * DELETE /tasks/:taskId
 */
export const deleteTask = asyncHandler(async (req, res) => {
    const { taskId } = req.validated.params;
    await taskService.deleteTask(taskId, req.user);
    return ok(res, null, "Task archived");
});

/**
 * POST /tasks/:taskId/assignees
 */
export const assignTaskUsers = asyncHandler(async (req, res) => {
    const { taskId } = req.validated.params;
    const { userIds } = req.validated.body;
    const assignees = await taskAssignmentService.assignTaskUsers(
        taskId,
        req.user,
        userIds
    );
    return ok(res, { assignees }, "Task assigned");
});

/**
 * DELETE /tasks/:taskId/assignees/:userId
 */
export const unassignTaskUser = asyncHandler(async (req, res) => {
    const { taskId, userId } = req.validated.params;
    const assignees = await taskAssignmentService.unassignTaskUser(
        taskId,
        userId,
        req.user
    );
    return ok(res, { assignees }, "User unassigned");
});

/**
 * GET /tasks/:taskId/activity
 */
export const getTaskActivity = asyncHandler(async (req, res) => {
    const { taskId } = req.validated.params;
    const data = await activityService.getTaskActivity(
        taskId,
        req.user,
        req.validated.query
    );
    return ok(res, data, "Task activity retrieved");
});
