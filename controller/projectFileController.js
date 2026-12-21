import { isValidObjectId } from "mongoose";
import Task from "../models/Task.js";
import ProjectFile, { FILE_CATEGORIES } from "../models/ProjectFile.js";
import { uploadToS3, deleteS3File } from "../utils/s3Upload/s3.js";
import { ok, fail } from "../utils/apiResponse.js";
import { asyncHandler as handle } from "../utils/asyncHandler.js";
import { paginate } from "../utils/pagination.js";
import {
    isProjectMember,
    canManageProject,
    requireProject as loadProject,
} from "../services/projectAccess.service.js";

/* ------------------------- PROJECT FILES AND LINKS ------------------------- */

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

// multer gives req.file, req.files (array) or req.files (object from .fields)
const getUploadedFiles = (req) => {
    if (Array.isArray(req.files)) return req.files;
    if (req.files && typeof req.files === "object") return Object.values(req.files).flat();
    return req.file ? [req.file] : [];
};

// POST /projects/:projectId/files
// ONE endpoint for files AND links:
//  - multipart/form-data with `files` (1-10)  -> uploads files
//  - JSON (or form field) with `url`          -> adds a link
// Common optional fields: taskId, category, description (and name for links)
// Always responds with an array of the created items.
export const uploadProjectFiles = handle(async (req, res) => {
    const project = await loadProject(req.params.projectId, res);
    if (!project) return;
    if (!(await isProjectMember(req.user, project))) return fail(res, "Not authorized", 403);

    const files = getUploadedFiles(req);
    const rawUrl = typeof req.body.url === "string" ? req.body.url.trim() : "";

    if (files.length && rawUrl) return fail(res, "Send either files or a link, not both");
    if (!files.length && !rawUrl) return fail(res, "Attach at least one file or provide a link url");

    const { name, taskId, category, description } = req.body;
    if (category && !FILE_CATEGORIES.includes(category)) return fail(res, "Invalid category");

    let task = null;
    if (taskId) {
        if (!isValidObjectId(taskId)) return fail(res, "Invalid task id");
        task = await Task.findOne({ _id: taskId, project: project._id, isArchived: false }).select("_id");
        if (!task) return fail(res, "Task not found in this project", 404);
    }

    /* -------------------------------- link -------------------------------- */
    if (rawUrl) {
        if (rawUrl.length > 2000) return fail(res, "url is too long");

        let parsed;
        try {
            parsed = new URL(rawUrl);
        } catch {
            return fail(res, "Invalid URL");
        }
        if (!["http:", "https:"].includes(parsed.protocol)) {
            return fail(res, "Only http and https links are allowed");
        }

        const duplicate = await ProjectFile.exists({
            project: project._id,
            type: "link",
            url: rawUrl,
            task: task ? task._id : null,
        });
        if (duplicate) return fail(res, "This link has already been added", 409);

        const provider = detectLinkProvider(parsed.hostname, parsed.pathname);

        const link = await ProjectFile.create({
            project: project._id,
            task: task ? task._id : null,
            type: "link",
            name: (name || "").trim() || PROVIDER_LABELS[provider] || parsed.hostname,
            url: rawUrl, // stored exactly as entered, so #gid=... is kept
            provider,
            category: category || "other",
            description: description || "",
            uploadedBy: req.user._id,
        });

        await link.populate("uploadedBy", "name employeeId profilePhoto");
        return ok(res, [link], "Link added", 201);
    }

    /* -------------------------------- files -------------------------------- */
    if (files.length > MAX_FILES_PER_UPLOAD) {
        return fail(res, `You can upload up to ${MAX_FILES_PER_UPLOAD} files at a time`);
    }
    for (const f of files) {
        if (!ALLOWED_FILE_TYPES.includes(f.mimetype)) {
            return fail(res, `File type not allowed: ${f.originalname}`);
        }
        if (f.size > MAX_FILE_SIZE) return fail(res, `${f.originalname} is larger than 10 MB`);
    }

    const uploaded = [];
    let docs;
    try {
        for (const file of files) {
            const result = await uploadToS3(file.buffer, file.originalname, file.mimetype);
            uploaded.push({ file, result });
        }

        docs = await ProjectFile.insertMany(
            uploaded.map(({ file, result }) => ({
                project: project._id,
                task: task ? task._id : null,
                type: "file",
                // images are converted to WebP, so keep the displayed extension in sync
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
                uploadedBy: req.user._id,
            }))
        );
    } catch (err) {
        // do not leave orphan files in S3 if something failed midway
        await Promise.all(uploaded.map((u) => deleteS3File(u.result.Location).catch(() => { })));
        throw err;
    }

    await ProjectFile.populate(docs, { path: "uploadedBy", select: "name employeeId profilePhoto" });
    return ok(res, docs, "Files uploaded", 201);
});

// GET /projects/:projectId/files?type=file|link&task=<id|none>&category=&search=&page=&limit=
export const getProjectFiles = handle(async (req, res) => {
    const project = await loadProject(req.params.projectId, res);
    if (!project) return;
    if (!(await isProjectMember(req.user, project))) return fail(res, "Not authorized", 403);

    const { task, category, search, type } = req.query;
    const { page, limit, skip } = paginate(req);

    const filter = { project: project._id };
    if (type === "link") filter.type = "link";
    else if (type === "file") filter.type = { $ne: "link" };

    if (task === "none") filter.task = null;
    else if (task) {
        if (!isValidObjectId(task)) return fail(res, "Invalid task id");
        filter.task = task;
    }
    if (category) filter.category = category;
    if (search) filter.name = new RegExp(search, "i");

    const [files, total] = await Promise.all([
        ProjectFile.find(filter)
            .populate("uploadedBy", "name employeeId profilePhoto")
            .populate("task", "title")
            .sort({ createdAt: -1 })
            .skip(skip)
            .limit(limit),
        ProjectFile.countDocuments(filter),
    ]);

    return ok(res, { files, total, page, pages: Math.ceil(total / limit) });
});

// DELETE /projects/:projectId/files/:fileId   (uploader, project manager/lead or admin/hr)
export const deleteProjectFile = handle(async (req, res) => {
    const { fileId } = req.params;
    if (!isValidObjectId(fileId)) return fail(res, "Invalid file id");

    const project = await loadProject(req.params.projectId, res);
    if (!project) return;

    const file = await ProjectFile.findOne({ _id: fileId, project: project._id });
    if (!file) return fail(res, "File not found", 404);

    const isOwner = String(file.uploadedBy) === String(req.user._id);
    if (!isOwner && !(await canManageProject(req.user, project))) {
        return fail(res, "Not authorized", 403);
    }

    // links point to external sites, so there is nothing to remove from S3
    if (file.type !== "link") {
        await deleteS3File(file.url); // throws if S3 delete fails, so the record stays
    }
    await file.deleteOne();
    return ok(res, null, file.type === "link" ? "Link deleted" : "File deleted");
});
