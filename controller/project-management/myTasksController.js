import * as myTasksService from "../../services/project-management/myTasks.service.js";
import { ok } from "../../utils/apiResponse.js";
import { asyncHandler } from "../../utils/asyncHandler.js";

/**
 * GET /my-tasks/projects
 */
export const getMyTaskProjects = asyncHandler(async (req, res) => {
    const projects = await myTasksService.getAccessibleProjects(req.user);
    return ok(res, projects, "Accessible projects retrieved");
});

/**
 * GET /my-tasks
 */
export const getMyTasks = asyncHandler(async (req, res) => {
    const data = await myTasksService.queryTasks(req.user, req.validated.query);
    return ok(res, data, "Tasks retrieved");
});
