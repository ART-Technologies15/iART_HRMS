import * as myTasksService from "../../services/project-management/myTasks.service.js";
import * as projectService from "../../services/project-management/project.service.js";
import { ok } from "../../utils/apiResponse.js";
import { asyncHandler } from "../../utils/asyncHandler.js";

/* ------------------------------ PROJECTS ------------------------------ */

/**
 * POST /projects
 */
export const createProject = asyncHandler(async (req, res) => {
    const project = await projectService.createProject(req.user, req.validated.body);
    return ok(res, project, "Project created", 201);
});

/**
 * GET /projects
 */
export const getProjects = asyncHandler(async (req, res) => {
    const data = await projectService.getProjects(req.user, req.validated.query);
    return ok(res, data, "Projects retrieved");
});

/**
 * GET /projects/my
 * Delegates to the same service as /my-tasks/projects to avoid duplicate logic.
 */
export const getMyProjects = asyncHandler(async (req, res) => {
    const data = await myTasksService.getAccessibleProjects(req.user);
    return ok(res, data, "Accessible projects retrieved");
});

/**
 * GET /projects/:projectId
 */
export const getProjectById = asyncHandler(async (req, res) => {
    const { projectId } = req.validated.params;
    const data = await projectService.getProjectById(projectId, req.user);
    return ok(res, data, "Project retrieved");
});

/**
 * PUT /projects/:projectId
 */
export const updateProject = asyncHandler(async (req, res) => {
    const { projectId } = req.validated.params;
    const project = await projectService.updateProject(
        projectId,
        req.user,
        req.validated.body
    );
    return ok(res, project, "Project updated");
});

/**
 * PATCH /projects/:projectId/status
 */
export const updateProjectStatus = asyncHandler(async (req, res) => {
    const { projectId } = req.validated.params;
    const project = await projectService.updateProjectStatus(
        projectId,
        req.user,
        req.validated.body
    );
    return ok(res, project, "Project status updated");
});

/**
 * DELETE /projects/:projectId
 */
export const deleteProject = asyncHandler(async (req, res) => {
    const { projectId } = req.validated.params;
    await projectService.archiveProject(projectId, req.user);
    return ok(res, null, "Project archived");
});

/* ------------------------- PROJECT MEMBERS ------------------------- */

/**
 * GET /projects/:projectId/members
 */
export const getProjectMembers = asyncHandler(async (req, res) => {
    const { projectId } = req.validated.params;
    const data = await projectService.getProjectMembers(projectId, req.user);
    return ok(res, data, "Project members retrieved");
});

/**
 * POST /projects/:projectId/members
 */
export const addProjectMembers = asyncHandler(async (req, res) => {
    const { projectId } = req.validated.params;
    const result = await projectService.addProjectMembers(
        projectId,
        req.user,
        req.validated.body
    );
    return ok(res, result, "Members added");
});

/**
 * DELETE /projects/:projectId/members/:userId
 */
export const removeProjectMember = asyncHandler(async (req, res) => {
    const { projectId, userId } = req.validated.params;
    await projectService.removeProjectMember(projectId, userId, req.user);
    return ok(res, null, "Member removed");
});
