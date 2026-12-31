import * as projectFileService from "../../services/project-management/projectFile.service.js";
import { ok } from "../../utils/apiResponse.js";
import { asyncHandler as handle } from "../../utils/asyncHandler.js";
import { getUploadedFiles } from "../../utils/request.js";

/* ------------------------- PROJECT FILES AND LINKS ------------------------- */

export const uploadProjectFiles = handle(async (req, res) => {
    const files = getUploadedFiles(req);
    const { items, message } = await projectFileService.uploadProjectFilesOrLink(
        req.params.projectId,
        req.user,
        files,
        req.body
    );
    return ok(res, items, message, 201);
});

export const getProjectFiles = handle(async (req, res) => {
    const data = await projectFileService.getProjectFiles(
        req.params.projectId,
        req.user,
        req.query
    );
    return ok(res, data);
});

export const deleteProjectFile = handle(async (req, res) => {
    const message = await projectFileService.deleteProjectFile(
        req.params.projectId,
        req.params.fileId,
        req.user
    );
    return ok(res, null, message);
});
