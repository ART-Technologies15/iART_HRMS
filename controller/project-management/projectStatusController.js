import * as projectStatusService from "../../services/project-management/projectStatus.service.js";
import { ok } from "../../utils/apiResponse.js";
import { asyncHandler } from "../../utils/asyncHandler.js";

/**
 * GET /projects/:projectId/statuses?includeRemoved=true|false
 */
export const getProjectStatuses = asyncHandler(async (req, res) => {
    const { projectId } = req.validated.params;
    const { includeRemoved } = req.validated.query;
    const result = await projectStatusService.listStatuses(projectId, req.user, includeRemoved);
    return ok(res, result, "Project statuses retrieved");
});

/**
 * POST /projects/:projectId/statuses
 */
export const createProjectStatus = asyncHandler(async (req, res) => {
    const { projectId } = req.validated.params;
    const status = await projectStatusService.createStatus(projectId, req.user, req.validated.body);
    return ok(res, status, "Status created", 201);
});

/**
 * PATCH /projects/:projectId/statuses/:key
 */
export const updateProjectStatus = asyncHandler(async (req, res) => {
    const { projectId, key } = req.validated.params;
    const status = await projectStatusService.updateStatus(
        projectId,
        key,
        req.user,
        req.validated.body
    );
    return ok(res, status, "Status updated");
});

/**
 * PUT /projects/:projectId/statuses/reorder
 */
export const reorderProjectStatuses = asyncHandler(async (req, res) => {
    const { projectId } = req.validated.params;
    const { keys } = req.validated.body;
    const statuses = await projectStatusService.reorderStatuses(projectId, req.user, keys);
    return ok(res, { statuses }, "Statuses reordered");
});

/**
 * DELETE /projects/:projectId/statuses/:key
 */
export const deleteProjectStatus = asyncHandler(async (req, res) => {
    const { projectId, key } = req.validated.params;
    const result = await projectStatusService.removeStatus(projectId, key, req.user);
    return ok(res, { movedTasks: result.movedTasks }, "Status removed");
});
