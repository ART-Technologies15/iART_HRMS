import { isValidObjectId } from "mongoose";
import Task from "../models/Task.js";
import ProjectNote from "../models/ProjectNote.js";
import { ok, fail } from "../utils/apiResponse.js";
import { asyncHandler as handle } from "../utils/asyncHandler.js";
import { paginate } from "../utils/pagination.js";
import {
    isProjectMember,
    requireProject as loadProject,
} from "../services/projectAccess.service.js";

/* ------------------------- PROJECT NOTES (private) ------------------------- */
// Notes are visible only to their owner: every query below is scoped to
// req.user._id, and a note that belongs to someone else is reported as 404.

const escapeRegex = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

// POST /projects/:projectId/notes   body: { title?, content, taskId?, isPinned? }
export const createProjectNote = handle(async (req, res) => {
    const project = await loadProject(req.params.projectId, res);
    if (!project) return;
    if (!(await isProjectMember(req.user, project))) return fail(res, "Not authorized", 403);

    const { taskId, isPinned = false } = req.body;
    const title = String(req.body.title || "").trim();
    const content = typeof req.body.content === "string" ? req.body.content.trim() : "";

    if (!content) return fail(res, "content is required");
    if (content.length > 10000) return fail(res, "content must be 10000 characters or less");
    if (title.length > 150) return fail(res, "title must be 150 characters or less");

    let task = null;
    if (taskId) {
        if (!isValidObjectId(taskId)) return fail(res, "Invalid task id");
        task = await Task.findOne({ _id: taskId, project: project._id, isArchived: false }).select("_id");
        if (!task) return fail(res, "Task not found in this project", 404);
    }

    const note = await ProjectNote.create({
        project: project._id,
        user: req.user._id,
        task: task ? task._id : null,
        title,
        content,
        isPinned: Boolean(isPinned),
    });

    await note.populate("task", "title");
    return ok(res, note, "Note added", 201);
});

// GET /projects/:projectId/notes?task=<id|none>&pinned=true&search=&page=&limit=
export const getProjectNotes = handle(async (req, res) => {
    const project = await loadProject(req.params.projectId, res);
    if (!project) return;
    if (!(await isProjectMember(req.user, project))) return fail(res, "Not authorized", 403);

    const { task, pinned, search } = req.query;
    const { page, limit, skip } = paginate(req);

    const filter = { project: project._id, user: req.user._id };
    if (task === "none") filter.task = null;
    else if (task) {
        if (!isValidObjectId(task)) return fail(res, "Invalid task id");
        filter.task = task;
    }
    if (pinned === "true") filter.isPinned = true;
    if (search) {
        const rx = new RegExp(escapeRegex(search), "i");
        filter.$or = [{ title: rx }, { content: rx }];
    }

    const [notes, total] = await Promise.all([
        ProjectNote.find(filter)
            .populate("task", "title")
            .sort({ isPinned: -1, updatedAt: -1 })
            .skip(skip)
            .limit(limit),
        ProjectNote.countDocuments(filter),
    ]);

    return ok(res, { notes, total, page, pages: Math.ceil(total / limit) });
});

// PUT /projects/:projectId/notes/:noteId
// body (all optional): { title, content, isPinned, taskId }  (taskId: null clears the task)
export const updateProjectNote = handle(async (req, res) => {
    const { noteId } = req.params;
    if (!isValidObjectId(noteId)) return fail(res, "Invalid note id");

    const project = await loadProject(req.params.projectId, res);
    if (!project) return;
    if (!(await isProjectMember(req.user, project))) return fail(res, "Not authorized", 403);

    const note = await ProjectNote.findOne({
        _id: noteId,
        project: project._id,
        user: req.user._id,
    });
    if (!note) return fail(res, "Note not found", 404);

    if (req.body.title !== undefined) {
        const title = String(req.body.title || "").trim();
        if (title.length > 150) return fail(res, "title must be 150 characters or less");
        note.title = title;
    }

    if (req.body.content !== undefined) {
        const content = typeof req.body.content === "string" ? req.body.content.trim() : "";
        if (!content) return fail(res, "content cannot be empty");
        if (content.length > 10000) return fail(res, "content must be 10000 characters or less");
        note.content = content;
    }

    if (req.body.isPinned !== undefined) note.isPinned = Boolean(req.body.isPinned);

    if (req.body.taskId !== undefined) {
        if (req.body.taskId === null || req.body.taskId === "") {
            note.task = null;
        } else {
            if (!isValidObjectId(req.body.taskId)) return fail(res, "Invalid task id");
            const task = await Task.findOne({
                _id: req.body.taskId,
                project: project._id,
                isArchived: false,
            }).select("_id");
            if (!task) return fail(res, "Task not found in this project", 404);
            note.task = task._id;
        }
    }

    await note.save();
    await note.populate("task", "title");
    return ok(res, note, "Note updated");
});

// DELETE /projects/:projectId/notes/:noteId
export const deleteProjectNote = handle(async (req, res) => {
    const { noteId } = req.params;
    if (!isValidObjectId(noteId)) return fail(res, "Invalid note id");

    const project = await loadProject(req.params.projectId, res);
    if (!project) return;
    if (!(await isProjectMember(req.user, project))) return fail(res, "Not authorized", 403);

    const note = await ProjectNote.findOneAndDelete({
        _id: noteId,
        project: project._id,
        user: req.user._id,
    });
    if (!note) return fail(res, "Note not found", 404);

    return ok(res, null, "Note deleted");
});
