import { isValidObjectId } from "mongoose";
import Task from "../models/Task.js";
import * as projectNoteRepo from "../repositories/projectNote.repository.js";
import { isProjectMember, requireProject } from "./projectAccess.service.js";
import { buildSearchRegex } from "../utils/request.js";
import { buildPageMeta, paginate } from "../utils/pagination.js";
import { AppError } from "../utils/AppError.js";

const resolveProjectTask = async (projectId, taskId) => {
    if (!isValidObjectId(taskId)) throw new AppError("Invalid task id", 400);
    const task = await Task.findOne({ _id: taskId, project: projectId, isArchived: false }).select("_id");
    if (!task) throw new AppError("Task not found in this project", 404);
    return task;
};

export const createProjectNote = async (projectId, user, body) => {
    const project = await requireProject(projectId);
    if (!(await isProjectMember(user, project))) throw new AppError("Not authorized", 403);

    const { taskId, isPinned = false } = body;
    const title = String(body.title || "").trim();
    const content = typeof body.content === "string" ? body.content.trim() : "";

    if (!content) throw new AppError("content is required", 400);
    if (content.length > 10000) throw new AppError("content must be 10000 characters or less", 400);
    if (title.length > 150) throw new AppError("title must be 150 characters or less", 400);

    const task = taskId ? await resolveProjectTask(project._id, taskId) : null;

    const note = await projectNoteRepo.create({
        project: project._id,
        user: user._id,
        task: task ? task._id : null,
        title,
        content,
        isPinned: Boolean(isPinned),
    });

    await note.populate("task", "title");
    return note;
};

export const getProjectNotes = async (projectId, user, query) => {
    const project = await requireProject(projectId);
    if (!(await isProjectMember(user, project))) throw new AppError("Not authorized", 403);

    const { task, pinned, search } = query;
    const { page, limit, skip } = paginate(query);

    const filter = { project: project._id, user: user._id };
    if (task === "none") filter.task = null;
    else if (task) {
        if (!isValidObjectId(task)) throw new AppError("Invalid task id", 400);
        filter.task = task;
    }
    if (pinned === "true") filter.isPinned = true;
    if (search) {
        const rx = buildSearchRegex(search);
        filter.$or = [{ title: rx }, { content: rx }];
    }

    const [notes, total] = await Promise.all([
        projectNoteRepo.findPaginated(filter, { skip, limit }),
        projectNoteRepo.countDocuments(filter),
    ]);

    const { pages } = buildPageMeta(total, page, limit);
    return { notes, total, page, pages };
};

export const updateProjectNote = async (projectId, noteId, user, body) => {
    if (!isValidObjectId(noteId)) throw new AppError("Invalid note id", 400);

    const project = await requireProject(projectId);
    if (!(await isProjectMember(user, project))) throw new AppError("Not authorized", 403);

    const note = await projectNoteRepo.findOne({
        _id: noteId,
        project: project._id,
        user: user._id,
    });
    if (!note) throw new AppError("Note not found", 404);

    if (body.title !== undefined) {
        const title = String(body.title || "").trim();
        if (title.length > 150) throw new AppError("title must be 150 characters or less", 400);
        note.title = title;
    }

    if (body.content !== undefined) {
        const content = typeof body.content === "string" ? body.content.trim() : "";
        if (!content) throw new AppError("content cannot be empty", 400);
        if (content.length > 10000) throw new AppError("content must be 10000 characters or less", 400);
        note.content = content;
    }

    if (body.isPinned !== undefined) note.isPinned = Boolean(body.isPinned);

    if (body.taskId !== undefined) {
        if (body.taskId === null || body.taskId === "") {
            note.task = null;
        } else {
            const task = await resolveProjectTask(project._id, body.taskId);
            note.task = task._id;
        }
    }

    await note.save();
    await note.populate("task", "title");
    return note;
};

export const deleteProjectNote = async (projectId, noteId, user) => {
    if (!isValidObjectId(noteId)) throw new AppError("Invalid note id", 400);

    const project = await requireProject(projectId);
    if (!(await isProjectMember(user, project))) throw new AppError("Not authorized", 403);

    const note = await projectNoteRepo.findOneAndDelete({
        _id: noteId,
        project: project._id,
        user: user._id,
    });
    if (!note) throw new AppError("Note not found", 404);
};
