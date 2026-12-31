import * as projectNoteService from "../../services/project-management/projectNote.service.js";
import { ok } from "../../utils/apiResponse.js";
import { asyncHandler as handle } from "../../utils/asyncHandler.js";

/* ------------------------- PROJECT NOTES (private) ------------------------- */

export const createProjectNote = handle(async (req, res) => {
    const note = await projectNoteService.createProjectNote(
        req.params.projectId,
        req.user,
        req.body
    );
    return ok(res, note, "Note added", 201);
});

export const getProjectNotes = handle(async (req, res) => {
    const data = await projectNoteService.getProjectNotes(
        req.params.projectId,
        req.user,
        req.query
    );
    return ok(res, data);
});

export const updateProjectNote = handle(async (req, res) => {
    const note = await projectNoteService.updateProjectNote(
        req.params.projectId,
        req.params.noteId,
        req.user,
        req.body
    );
    return ok(res, note, "Note updated");
});

export const deleteProjectNote = handle(async (req, res) => {
    await projectNoteService.deleteProjectNote(
        req.params.projectId,
        req.params.noteId,
        req.user
    );
    return ok(res, null, "Note deleted");
});
