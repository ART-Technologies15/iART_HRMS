import * as projectSummaryService from "../../services/project-management/projectSummary.service.js";
import { ok } from "../../utils/apiResponse.js";
import { asyncHandler } from "../../utils/asyncHandler.js";

export const getProjectSummary = asyncHandler(async (req, res) => {
    const data = await projectSummaryService.getProjectSummary(req.actor || req.user);
    return ok(res, data);
});

export const getClientProjectUsage = asyncHandler(async (req, res) => {
    const data = await projectSummaryService.getClientProjectUsage(
        req.actor || req.user,
        req.params.clientId
    );
    return ok(res, data);
});
