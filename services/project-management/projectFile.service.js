import { isValidObjectId } from "mongoose";
import Task from "../../models/project-management/Task.js";
import { FILE_CATEGORIES } from "../../models/project-management/ProjectFile.js";
import {
    VISIBILITY,
    VISIBILITY_VALUES,
} from "../../constants/project-management/projectConstants.js";
import {
    buildActorFields,
    isClientActor,
} from "../../policies/project-management/project.policy.js";
import * as projectFileRepo from "../../repositories/project-management/projectFile.repository.js";
import {
    canManageProject,
    isProjectMember,
    requireProject,
} from "./projectAccess.service.js";
import { deleteS3File, uploadToS3 } from "../../utils/s3Upload/s3.js";
import { buildPageMeta, paginate } from "../../utils/pagination.js";
import { buildSearchRegex } from "../../utils/request.js";
import { AppError } from "../../utils/AppError.js";

const PM_S3_PREFIX = "iART/pm";

const MAX_FILE_SIZE = 10 * 1024 * 1024; // 10 MB per file
const MAX_FILES_PER_UPLOAD = 10;
const ALLOWED_FILE_TYPES = [
    "image/jpeg", "image/jpg", "image/png", "image/webp", "image/gif",
    "image/tiff", "image/avif", "image/heic", "image/heif", "image/svg+xml",
    "application/pdf",
    "application/msword",
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    "application/vnd.ms-excel",
    "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    "text/csv", "application/csv",
    "application/vnd.ms-powerpoint",
    "application/vnd.openxmlformats-officedocument.presentationml.presentation",
    "text/plain",
];

const PROVIDER_LABELS = {
    google_sheets: "Google Sheet",
    google_docs: "Google Doc",
    google_slides: "Google Slides",
    google_forms: "Google Form",
    google_drive: "Google Drive",
    microsoft: "Microsoft 365 file",
    figma: "Figma file",
    notion: "Notion page",
    github: "GitHub link",
};

const detectLinkProvider = (hostname, pathname) => {
    const host = hostname.toLowerCase();
    if (host === "docs.google.com") {
        if (pathname.startsWith("/spreadsheets")) return "google_sheets";
        if (pathname.startsWith("/document")) return "google_docs";
        if (pathname.startsWith("/presentation")) return "google_slides";
        if (pathname.startsWith("/forms")) return "google_forms";
        return "google_drive";
    }
    if (host === "drive.google.com") return "google_drive";
    if (host === "sheets.google.com") return "google_sheets";
    if (
        host.endsWith("sharepoint.com") ||
        host.endsWith("onedrive.live.com") ||
        host === "1drv.ms" ||
        host.endsWith("office.com")
    ) return "microsoft";
    if (host.endsWith("figma.com")) return "figma";
    if (host.endsWith("notion.so") || host.endsWith("notion.site")) return "notion";
    if (host === "github.com") return "github";
    return "other";
};

const resolveProjectTask = async (projectId, taskId, actor) => {
    if (!taskId) return null;
    if (!isValidObjectId(taskId)) throw new AppError("Invalid task id", 400);
    const filter = { _id: taskId, project: projectId, isArchived: false };
    if (isClientActor(actor)) filter.visibility = VISIBILITY.CLIENT;
    const task = await Task.findOne(filter).select("_id");
    if (!task) throw new AppError("Task not found in this project", 404);
    return task;
};

export const uploadProjectFilesOrLink = async (projectId, user, files, body) => {
    const project = await requireProject(projectId);
    if (!(await isProjectMember(user, project))) {
        throw new AppError("Not authorized", 403);
    }

    const clientActor = isClientActor(user);
    const rawUrl = typeof body.url === "string" ? body.url.trim() : "";
    if (files.length && rawUrl) throw new AppError("Send either files or a link, not both", 400);
    if (!files.length && !rawUrl) throw new AppError("Attach at least one file or provide a link url", 400);

    const { name, taskId, category, description } = body;
    if (category && !FILE_CATEGORIES.includes(category)) {
        throw new AppError("Invalid category", 400);
    }
    const visibility = clientActor
        ? VISIBILITY.CLIENT
        : VISIBILITY_VALUES.includes(body.visibility)
            ? body.visibility
            : VISIBILITY.INTERNAL;

    const task = await resolveProjectTask(project._id, taskId, user);
    const uploaderFields = buildActorFields(user, {
        typeField: "uploadedByType",
        staffField: "uploadedBy",
        clientField: "uploadedByClient",
    });

    if (rawUrl) {
        if (rawUrl.length > 2000) throw new AppError("url is too long", 400);

        let parsed;
        try {
            parsed = new URL(rawUrl);
        } catch {
            throw new AppError("Invalid URL", 400);
        }
        if (!["http:", "https:"].includes(parsed.protocol)) {
            throw new AppError("Only http and https links are allowed", 400);
        }

        const duplicate = await projectFileRepo.exists({
            project: project._id,
            type: "link",
            url: rawUrl,
            task: task ? task._id : null,
        });
        if (duplicate) throw new AppError("This link has already been added", 409);

        const provider = detectLinkProvider(parsed.hostname, parsed.pathname);

        const link = await projectFileRepo.create({
            project: project._id,
            task: task ? task._id : null,
            type: "link",
            name: (name || "").trim() || PROVIDER_LABELS[provider] || parsed.hostname,
            url: rawUrl,
            provider,
            category: category || "other",
            description: description || "",
            visibility,
            ...uploaderFields,
        });

        await link.populate([
            { path: "uploadedBy", select: "name employeeId profilePhoto" },
            { path: "uploadedByClient", select: "name company email" },
        ]);
        return { items: [link], message: "Link added" };
    }

    if (files.length > MAX_FILES_PER_UPLOAD) {
        throw new AppError(`You can upload up to ${MAX_FILES_PER_UPLOAD} files at a time`, 400);
    }
    for (const f of files) {
        if (!ALLOWED_FILE_TYPES.includes(f.mimetype)) {
            throw new AppError(`File type not allowed: ${f.originalname}`, 400);
        }
        if (f.size > MAX_FILE_SIZE) {
            throw new AppError(`${f.originalname} is larger than 10 MB`, 400);
        }
    }

    const uploaded = [];
    let docs;
    try {
        for (const file of files) {
            const result = await uploadToS3(file.buffer, file.originalname, file.mimetype, {
                prefix: PM_S3_PREFIX,
            });
            uploaded.push({ file, result });
        }

        docs = await projectFileRepo.insertMany(
            uploaded.map(({ file, result }) => ({
                project: project._id,
                task: task ? task._id : null,
                type: "file",
                name:
                    result.mimeType === "image/webp" && file.mimetype !== "image/webp"
                        ? file.originalname.replace(/\.[^.]+$/, "") + ".webp"
                        : file.originalname,
                url: result.Location,
                key: result.Key,
                mimeType: result.mimeType,
                size: result.size ?? file.size,
                category: category || "other",
                description: description || "",
                visibility,
                ...uploaderFields,
            }))
        );
    } catch (err) {
        await Promise.all(uploaded.map((u) => deleteS3File(u.result.Location).catch(() => { })));
        throw err;
    }

    await projectFileRepo.populate(docs, [
        { path: "uploadedBy", select: "name employeeId profilePhoto" },
        { path: "uploadedByClient", select: "name company email" },
    ]);
    return { items: docs, message: "Files uploaded" };
};

export const getProjectFiles = async (projectId, user, query) => {
    const project = await requireProject(projectId);
    if (!(await isProjectMember(user, project))) {
        throw new AppError("Not authorized", 403);
    }

    const { task, category, search, type, visibility } = query;
    const { page, limit, skip } = paginate(query);

    const filter = { project: project._id };
    if (isClientActor(user)) {
        filter.visibility = VISIBILITY.CLIENT;
    } else if (VISIBILITY_VALUES.includes(visibility)) {
        filter.visibility = visibility;
    }

    if (type === "link") filter.type = "link";
    else if (type === "file") filter.type = { $ne: "link" };

    if (task === "none") filter.task = null;
    else if (task) {
        if (!isValidObjectId(task)) throw new AppError("Invalid task id", 400);
        filter.task = task;
    }
    if (category) filter.category = category;
    if (search) filter.name = buildSearchRegex(search);

    const [files, total] = await Promise.all([
        projectFileRepo.findPaginated(filter, { skip, limit }),
        projectFileRepo.countDocuments(filter),
    ]);

    const { pages } = buildPageMeta(total, page, limit);
    return { files, total, page, pages };
};

export const deleteProjectFile = async (projectId, fileId, user) => {
    if (!isValidObjectId(fileId)) throw new AppError("Invalid file id", 400);

    const project = await requireProject(projectId);
    const fileFilter = { _id: fileId, project: project._id };
    if (isClientActor(user)) fileFilter.visibility = VISIBILITY.CLIENT;
    const file = await projectFileRepo.findOne(fileFilter);
    if (!file) throw new AppError("File not found", 404);

    const isOwner = isClientActor(user)
        ? file.uploadedByType === "client" && String(file.uploadedByClient) === String(user._id)
        : String(file.uploadedBy) === String(user._id);
    if (!isOwner && !(await canManageProject(user, project))) {
        throw new AppError("Not authorized", 403);
    }

    if (file.type !== "link") {
        await deleteS3File(file.url);
    }
    await file.deleteOne();
    return file.type === "link" ? "Link deleted" : "File deleted";
};
