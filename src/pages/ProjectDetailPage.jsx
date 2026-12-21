import React, { useEffect, useMemo, useState, useCallback, useRef } from "react";
import { useParams, useNavigate, Link } from "react-router-dom";
import {
  ArrowLeft, Plus, Pencil, Trash2, Users, FolderKanban,
  Search, SlidersHorizontal,
  FileText, FileImage, FileSpreadsheet, File, Link2, ExternalLink,
  Upload, X, Image as ImageIcon, FileType, Loader2,
  Pin, PinOff, Lock, StickyNote,
} from "lucide-react";
import { toast } from "react-toastify";
import ConfirmDeleteModal from "../components/ConfirmDeleteModal";
import ConfirmationModal from "../reusableComponents/ConfirmationModal";
import ProjectFormModal from "../components/myTasks/ProjectFormModal";
import ProjectMembersModal from "../components/myTasks/ProjectMembersModal";
import ManageStatusesModal from "../components/myTasks/ManageStatusesModal";
import TaskListView from "../components/myTasks/TaskListView";
import TaskFormModal from "../components/myTasks/TaskFormModal";
import TaskDrawer from "../components/myTasks/TaskDrawer";
import Pagination from "../reusableComponents/Pagination";
import { useAuth } from "../context/AuthContext";
import {
  getProjectById,
  getProjectMembers,
  removeProjectMember,
  getProjectTasks,
  getProjectStatuses,
  deleteTask,
  updateTaskStatus,
  toggleTaskComplete,
  uploadProjectFiles,
  addProjectLink,
  getProjectFiles,
  deleteProjectFile,
  createProjectNote,
  getProjectNotes,
  updateProjectNote,
  deleteProjectNote,
} from "../api/projectApi";
import { getErrorMessage } from "../helper/apiError";
import { normalizeStatus } from "../constants/taskConstants";

const fileCategoryOptions = ["document", "design", "report", "other"];

const ALLOWED_FILE_EXTENSIONS = [
  "jpg", "jpeg", "png", "webp", "gif", "tiff", "tif", "avif", "heic", "heif", "svg",
  "pdf",
  "doc", "docx",
  "xls", "xlsx", "csv",
  "ppt", "pptx",
  "txt",
];
const ALLOWED_MIME_PREFIXES = [
  "image/jpeg", "image/png", "image/webp", "image/gif", "image/tiff", "image/avif",
  "image/heic", "image/heif", "image/svg+xml",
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
const MAX_FILES = 10;
const MAX_FILE_SIZE = 10 * 1024 * 1024; // 10 MB

const StatusBadge = ({ value }) => {
  const classes = {
    planning: "bg-slate-100 text-slate-700",
    active: "bg-emerald-100 text-emerald-700",
    on_hold: "bg-amber-100 text-amber-700",
    completed: "bg-blue-100 text-blue-700",
    cancelled: "bg-red-100 text-red-700",
  };
  return <span className={`inline-flex rounded-full px-2.5 py-1 text-[11px] font-semibold capitalize ${classes[value] || "bg-slate-100 text-slate-700"}`}>{value?.replace(/_/g, " ") || "-"}</span>;
};

const PriorityBadge = ({ value }) => {
  const classes = { low: "bg-emerald-100 text-emerald-700", medium: "bg-amber-100 text-amber-700", high: "bg-orange-100 text-orange-700", critical: "bg-red-100 text-red-700" };
  return <span className={`inline-flex rounded-full px-2.5 py-1 text-[11px] font-semibold capitalize ${classes[value] || "bg-slate-100 text-slate-700"}`}>{value || "-"}</span>;
};

const CategoryBadge = ({ value }) => (
  <span className="inline-flex rounded-full bg-slate-100 px-2.5 py-1 text-[11px] font-semibold capitalize text-slate-700">
    {value || "other"}
  </span>
);

const formatDate = (value) => {
  if (!value) return "-";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return value;
  return d.toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" });
};

const formatDateTime = (value) => {
  if (!value) return "-";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return value;
  return d.toLocaleString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
};

const NOTE_TITLE_MAX = 150;
const NOTE_CONTENT_MAX = 10000;

const formatFileSize = (bytes) => {
  if (bytes == null || Number.isNaN(Number(bytes))) return "";
  const n = Number(bytes);
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / (1024 * 1024)).toFixed(1)} MB`;
};

const normalizeMemberList = (value) => {
  if (Array.isArray(value)) return value;
  if (!value) return [];
  if (Array.isArray(value.members)) return value.members;
  if (Array.isArray(value.data)) return value.data;
  if (Array.isArray(value.data?.members)) return value.data.members;
  return [];
};

const getFileIcon = (item) => {
  if (item.type === "link") {
    const provider = (item.provider || "").toLowerCase();
    if (provider.includes("sheet")) return <FileSpreadsheet className="h-5 w-5 text-emerald-600" />;
    if (provider.includes("doc")) return <FileText className="h-5 w-5 text-blue-600" />;
    if (provider.includes("slide")) return <FileType className="h-5 w-5 text-orange-600" />;
    if (provider.includes("form")) return <FileText className="h-5 w-5 text-violet-600" />;
    if (provider.includes("drive")) return <FolderKanban className="h-5 w-5 text-amber-600" />;
    if (provider.includes("figma")) return <ImageIcon className="h-5 w-5 text-pink-600" />;
    if (provider.includes("notion")) return <FileText className="h-5 w-5 text-slate-700" />;
    if (provider.includes("github")) return <File className="h-5 w-5 text-slate-800" />;
    if (provider.includes("microsoft")) return <FileSpreadsheet className="h-5 w-5 text-blue-700" />;
    return <Link2 className="h-5 w-5 text-slate-500" />;
  }
  const mime = (item.mimeType || "").toLowerCase();
  if (mime.startsWith("image/")) return <FileImage className="h-5 w-5 text-sky-600" />;
  if (mime.includes("pdf")) return <FileText className="h-5 w-5 text-red-600" />;
  if (mime.includes("sheet") || mime.includes("excel") || mime.includes("csv")) return <FileSpreadsheet className="h-5 w-5 text-emerald-600" />;
  if (mime.includes("word") || mime.includes("document") || mime.includes("text")) return <FileText className="h-5 w-5 text-blue-600" />;
  if (mime.includes("presentation") || mime.includes("powerpoint")) return <FileType className="h-5 w-5 text-orange-600" />;
  return <File className="h-5 w-5 text-slate-500" />;
};

const isImageMime = (mime) => (mime || "").toLowerCase().startsWith("image/");

const validateClientFile = (file) => {
  if (file.size > MAX_FILE_SIZE) { return `"${file.name}" exceeds 10 MB (${formatFileSize(file.size)}).`; }
  const ext = (file.name.split(".").pop() || "").toLowerCase();
  const mimeOk = ALLOWED_MIME_PREFIXES.some((m) => (file.type || "").toLowerCase() === m || (file.type || "").toLowerCase().startsWith(m.split("/")[0] + "/") && m.includes(file.type));
  const extOk = ALLOWED_FILE_EXTENSIONS.includes(ext);
  // Prefer extension when mime is empty (some browsers)
  if (!extOk && !mimeOk) {
    return `"${file.name}" has an unsupported type. Allowed: images, PDF, Word, Excel, CSV, PowerPoint, plain text.`;
  }
  if (!extOk && file.type && !ALLOWED_MIME_PREFIXES.includes(file.type.toLowerCase())) {
    // loose check for image/*
    if (!(file.type.toLowerCase().startsWith("image/") && ["jpeg", "jpg", "png", "webp", "gif", "tiff", "tif", "avif", "heic", "heif", "svg"].includes(ext))) {
      return `"${file.name}" has an unsupported type. Allowed: images, PDF, Word, Excel, CSV, PowerPoint, plain text.`;
    }
  }
  return null;
};

/* â”€â”€â”€ Upload Files Modal â”€â”€â”€ */
const UploadFilesModal = ({ open, onClose, onSuccess, projectId, tasks = [], lockedTaskId = null }) => {
  const [files, setFiles] = useState([]);
  const [category, setCategory] = useState("other");
  const [description, setDescription] = useState("");
  const [taskId, setTaskId] = useState(lockedTaskId || "");
  const [submitting, setSubmitting] = useState(false);
  const [errors, setErrors] = useState([]);
  const [dragOver, setDragOver] = useState(false);
  const inputRef = useRef(null);

  useEffect(() => {
    if (!open) return;
    setFiles([]);
    setCategory("other");
    setDescription("");
    setTaskId(lockedTaskId || "");
    setErrors([]);
    setSubmitting(false);
  }, [open, lockedTaskId]);

  const addFiles = (fileList) => {
    const incoming = Array.from(fileList || []);
    const nextErrors = [];
    const accepted = [];
    const currentCount = files.length;

    for (const file of incoming) {
      if (currentCount + accepted.length >= MAX_FILES) {
        nextErrors.push(`Maximum ${MAX_FILES} files allowed.`);
        break;
      }
      const err = validateClientFile(file);
      if (err) nextErrors.push(err);
      else accepted.push(file);
    }
    if (accepted.length) setFiles((prev) => [...prev, ...accepted].slice(0, MAX_FILES));
    setErrors(nextErrors);
  };

  const removeFile = (index) => {
    setFiles((prev) => prev.filter((_, i) => i !== index));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (files.length === 0) {
      setErrors(["Select at least one file."]);
      return;
    }
    setSubmitting(true);
    setErrors([]);
    try {
      const extra = {
        category: category || "other",
        description: description || undefined,
        taskId: taskId || undefined,
      };
      const res = await uploadProjectFiles(projectId, files, extra);
      if (res?.success) {
        toast.success(files.length === 1 ? "File uploaded" : `${files.length} files uploaded`);
        onSuccess?.();
        onClose();
      } else {
        toast.error(res?.message || "Upload failed");
      }
    } catch (err) {
      toast.error(err?.response?.data?.message || "Upload failed");
    } finally {
      setSubmitting(false);
    }
  };

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
      <div className="flex max-h-[90vh] w-full max-w-lg flex-col overflow-hidden rounded-2xl bg-white shadow-2xl">
        <div className="mb-4 flex shrink-0 items-center justify-between px-6 pt-6">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-slate-400">Files</p>
            <h2 className="mt-1 text-xl font-semibold text-slate-800">Upload files</h2>
          </div>
          <button type="button" onClick={onClose} className="rounded-lg border border-slate-200 px-2 py-1 text-slate-500 hover:bg-slate-50">Close</button>
        </div>

        <form onSubmit={handleSubmit} className="flex min-h-0 flex-1 flex-col">
          <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-6 pb-4">
            <div
              onDragOver={(e) => { e.preventDefault(); setDragOver(true); }}
              onDragLeave={() => setDragOver(false)}
              onDrop={(e) => { e.preventDefault(); setDragOver(false); addFiles(e.dataTransfer.files); }}
              className={`rounded-xl border-2 border-dashed p-6 text-center transition ${dragOver ? "border-blue-400 bg-blue-50" : "border-slate-300 bg-slate-50"}`}
            >
              <Upload className="mx-auto h-8 w-8 text-slate-400" />
              <p className="mt-2 text-sm text-slate-600">Drag & drop files here, or</p>
              <button type="button" onClick={() => inputRef.current?.click()} className="mt-2 text-sm font-medium text-blue-600 hover:underline">
                browse
              </button>
              <input
                ref={inputRef}
                type="file"
                multiple
                className="hidden"
                accept=".jpg,.jpeg,.png,.webp,.gif,.tiff,.tif,.avif,.heic,.heif,.svg,.pdf,.doc,.docx,.xls,.xlsx,.csv,.ppt,.pptx,.txt,image/*,application/pdf"
                onChange={(e) => { addFiles(e.target.files); e.target.value = ""; }}
              />
              <p className="mt-2 text-xs text-slate-400">Max {MAX_FILES} files Â· 10 MB each Â· images, PDF, Office, text</p>
            </div>

            {files.length > 0 && (
              <ul className="space-y-2">
                {files.map((file, index) => (
                  <li key={`${file.name}-${index}`} className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2">
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium text-slate-700">{file.name}</p>
                      <p className="text-xs text-slate-500">{formatFileSize(file.size)}</p>
                    </div>
                    <button type="button" onClick={() => removeFile(index)} className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-red-600" aria-label="Remove file">
                      <X size={16} />
                    </button>
                  </li>
                ))}
              </ul>
            )}

            {errors.length > 0 && (
              <div className="space-y-1 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2">
                {errors.map((msg, i) => (
                  <p key={i} className="text-xs text-amber-800">{msg}</p>
                ))}
              </div>
            )}

            <label className="block text-sm text-slate-700">
              <span className="mb-1 block font-medium">Category</span>
              <select value={category} onChange={(e) => setCategory(e.target.value)} className="w-full rounded-lg border border-slate-300 px-3 py-2 focus:border-blue-500 focus:outline-none">
                {fileCategoryOptions.map((c) => <option key={c} value={c}>{c}</option>)}
              </select>
            </label>

            <label className="block text-sm text-slate-700">
              <span className="mb-1 block font-medium">Description <span className="font-normal text-slate-400">(optional)</span></span>
              <textarea rows={2} value={description} onChange={(e) => setDescription(e.target.value)} className="w-full rounded-lg border border-slate-300 px-3 py-2 focus:border-blue-500 focus:outline-none" />
            </label>

            <label className="block text-sm text-slate-700">
              <span className="mb-1 block font-medium">Task</span>
              <select
                value={taskId}
                disabled={Boolean(lockedTaskId)}
                onChange={(e) => setTaskId(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 focus:border-blue-500 focus:outline-none disabled:bg-slate-100"
              >
                <option value="">Whole project</option>
                {tasks.map((t) => <option key={t._id} value={t._id}>{t.title}</option>)}
              </select>
              {lockedTaskId && <span className="mt-1 block text-xs text-slate-500">Attached to this task.</span>}
            </label>
          </div>

          <div className="sticky bottom-0 flex shrink-0 justify-end gap-3 border-t border-slate-200 bg-white px-6 py-4">
            <button type="button" onClick={onClose} disabled={submitting} className="rounded-lg border border-slate-200 px-4 py-2 text-sm text-slate-600 hover:bg-slate-50 disabled:opacity-50">Cancel</button>
            <button type="submit" disabled={submitting || files.length === 0} className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-50">
              {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
              {submitting ? "Uploadingâ€¦" : "Upload"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

/* â”€â”€â”€ Add Link Modal â”€â”€â”€ */
const AddLinkModal = ({ open, onClose, onSuccess, projectId, tasks = [], lockedTaskId = null }) => {
  const [url, setUrl] = useState("");
  const [name, setName] = useState("");
  const [category, setCategory] = useState("other");
  const [description, setDescription] = useState("");
  const [taskId, setTaskId] = useState(lockedTaskId || "");
  const [submitting, setSubmitting] = useState(false);
  const [urlError, setUrlError] = useState("");

  useEffect(() => {
    if (!open) return;
    setUrl("");
    setName("");
    setCategory("other");
    setDescription("");
    setTaskId(lockedTaskId || "");
    setUrlError("");
    setSubmitting(false);
  }, [open, lockedTaskId]);

  const validateUrl = (value) => {
    const trimmed = (value || "").trim();
    if (!trimmed) return "URL is required.";
    if (!/^https?:\/\//i.test(trimmed)) return "URL must start with http:// or https://";
    try {
      // Keep exact string; only validate structure
      // eslint-disable-next-line no-new
      new URL(trimmed);
      return "";
    } catch {
      return "Enter a valid URL.";
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    const err = validateUrl(url);
    if (err) {
      setUrlError(err);
      return;
    }
    setUrlError("");
    setSubmitting(true);
    try {
      const payload = {
        url: url.trim(), // keep exactly as pasted
        name: name.trim() || undefined,
        category: category || "other",
        description: description.trim() || undefined,
        taskId: taskId || undefined,
      };
      const res = await addProjectLink(projectId, payload);
      if (res?.success) {
        toast.success("Link added");
        onSuccess?.();
        onClose();
      } else {
        toast.error(res?.message || "Unable to add link");
      }
    } catch (err) {
      const status = err?.response?.status;
      const message = err?.response?.data?.message;
      if (status === 409) {
        toast.error(message || "This link has already been added");
      } else {
        toast.error(message || "Unable to add link");
      }
    } finally {
      setSubmitting(false);
    }
  };

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
      <div className="flex max-h-[90vh] w-full max-w-lg flex-col overflow-hidden rounded-2xl bg-white shadow-2xl">
        <div className="mb-4 flex shrink-0 items-center justify-between px-6 pt-6">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-slate-400">Links</p>
            <h2 className="mt-1 text-xl font-semibold text-slate-800">Add link</h2>
          </div>
          <button type="button" onClick={onClose} className="rounded-lg border border-slate-200 px-2 py-1 text-slate-500 hover:bg-slate-50">Close</button>
        </div>

        <form onSubmit={handleSubmit} className="flex min-h-0 flex-1 flex-col">
          <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-6 pb-4">
            <label className="block text-sm text-slate-700">
              <span className="mb-1 block font-medium">URL</span>
              <input
                required
                type="url"
                value={url}
                onChange={(e) => { setUrl(e.target.value); setUrlError(""); }}
                placeholder="https://docs.google.com/spreadsheets/..."
                className="w-full rounded-lg border border-slate-300 px-3 py-2 focus:border-blue-500 focus:outline-none"
              />
              {urlError && <span className="mt-1 block text-xs text-red-600">{urlError}</span>}
            </label>

            <label className="block text-sm text-slate-700">
              <span className="mb-1 block font-medium">Name <span className="font-normal text-slate-400">(optional)</span></span>
              <input
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Defaults to the site name, e.g. Google Sheet"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 focus:border-blue-500 focus:outline-none"
              />
            </label>

            <label className="block text-sm text-slate-700">
              <span className="mb-1 block font-medium">Category</span>
              <select value={category} onChange={(e) => setCategory(e.target.value)} className="w-full rounded-lg border border-slate-300 px-3 py-2 focus:border-blue-500 focus:outline-none">
                {fileCategoryOptions.map((c) => <option key={c} value={c}>{c}</option>)}
              </select>
            </label>

            <label className="block text-sm text-slate-700">
              <span className="mb-1 block font-medium">Description <span className="font-normal text-slate-400">(optional)</span></span>
              <textarea rows={2} value={description} onChange={(e) => setDescription(e.target.value)} className="w-full rounded-lg border border-slate-300 px-3 py-2 focus:border-blue-500 focus:outline-none" />
            </label>

            <label className="block text-sm text-slate-700">
              <span className="mb-1 block font-medium">Task</span>
              <select
                value={taskId}
                disabled={Boolean(lockedTaskId)}
                onChange={(e) => setTaskId(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 focus:border-blue-500 focus:outline-none disabled:bg-slate-100"
              >
                <option value="">Whole project</option>
                {tasks.map((t) => <option key={t._id} value={t._id}>{t.title}</option>)}
              </select>
              {lockedTaskId && <span className="mt-1 block text-xs text-slate-500">Attached to this task.</span>}
            </label>
          </div>

          <div className="sticky bottom-0 flex shrink-0 justify-end gap-3 border-t border-slate-200 bg-white px-6 py-4">
            <button type="button" onClick={onClose} disabled={submitting} className="rounded-lg border border-slate-200 px-4 py-2 text-sm text-slate-600 hover:bg-slate-50 disabled:opacity-50">Cancel</button>
            <button type="submit" disabled={submitting} className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-50">
              {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
              {submitting ? "Addingâ€¦" : "Add link"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

/* â”€â”€â”€ Single file/link row (shared by tab + task modal) â”€â”€â”€ */
const FileLinkRow = ({ item, currentUser, isAdmin, compact = false, onDelete, onOpen }) => {
  const canDelete =
    isAdmin ||
    String(item.uploadedBy?._id || item.uploadedBy) === String(currentUser?._id || "");

  const uploader = item.uploadedBy || {};
  const uploaderName = uploader.name || "Unknown";
  const initials = uploaderName
    .split(/\s+/)
    .map((p) => p[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();

  return (
    <div className={`flex flex-col gap-3 rounded-lg border border-slate-200 bg-white ${compact ? "p-3" : "p-4"} sm:flex-row sm:items-center sm:justify-between`}>
      <div className="flex min-w-0 flex-1 items-start gap-3">
        <div className="mt-0.5 shrink-0">
          {item.type === "file" && isImageMime(item.mimeType) && item.url ? (
            <img src={item.url} alt="" className="h-10 w-10 rounded-md border border-slate-200 object-cover" />
          ) : (
            <div className="flex h-10 w-10 items-center justify-center rounded-md bg-slate-50">
              {getFileIcon(item)}
            </div>
          )}
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <p className="truncate text-sm font-semibold text-slate-800">{item.name || (item.type === "link" ? "Link" : "File")}</p>
            <CategoryBadge value={item.category} />
            {item.task?.title ? (
              <span className="inline-flex max-w-[160px] truncate rounded-full bg-blue-50 px-2 py-0.5 text-[10px] font-medium text-blue-700" title={item.task.title}>
                {item.task.title}
              </span>
            ) : (
              <span className="inline-flex rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-medium text-slate-600">Project</span>
            )}
          </div>
          {item.description && (
            <p className="mt-0.5 line-clamp-1 text-xs text-slate-500">{item.description}</p>
          )}
          <div className="mt-1.5 flex flex-wrap items-center gap-2 text-xs text-slate-500">
            <span className="inline-flex items-center gap-1.5">
              {uploader.profilePhoto ? (
                <img src={uploader.profilePhoto} alt="" className="h-5 w-5 rounded-full object-cover" />
              ) : (
                <span className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-sky-100 text-[9px] font-semibold text-sky-700">{initials || "U"}</span>
              )}
              {uploaderName}
            </span>
            <span>Â·</span>
            <span>{formatDate(item.createdAt)}</span>
            {item.type === "file" && item.size != null && (
              <>
                <span>Â·</span>
                <span>{formatFileSize(item.size)}</span>
              </>
            )}
          </div>
        </div>
      </div>
      <div className="flex shrink-0 items-center gap-2">
        <a
          href={item.url}
          target="_blank"
          rel="noopener noreferrer"
          onClick={onOpen}
          className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
        >
          <ExternalLink size={14} />
          Open
        </a>
        {canDelete && (
          <button
            type="button"
            onClick={() => onDelete(item)}
            className="inline-flex items-center gap-1.5 rounded-md border border-red-200 bg-red-50 px-2.5 py-1.5 text-xs font-medium text-red-600 hover:bg-red-100"
          >
            <Trash2 size={14} />
            Delete
          </button>
        )}
      </div>
    </div>
  );
};

/* â”€â”€â”€ Files tab panel â”€â”€â”€ */
const ProjectFilesPanel = ({
  projectId,
  tasks,
  currentUser,
  isAdmin,
  onOpenUpload,
  onOpenLink,
}) => {
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [page, setPage] = useState(1);
  const [limit] = useState(10);
  const [pages, setPages] = useState(1);
  const [total, setTotal] = useState(0);
  const [searchInput, setSearchInput] = useState("");
  const [search, setSearch] = useState("");
  const [typeFilter, setTypeFilter] = useState(""); // "", "file", "link"
  const [categoryFilter, setCategoryFilter] = useState("");
  const [taskFilter, setTaskFilter] = useState(""); // "", "none", or taskId
  const [deleteTarget, setDeleteTarget] = useState(null);
  const searchTimer = useRef(null);

  const loadFiles = useCallback(async (requestedPage = page) => {
    try {
      setLoading(true);
      setError("");
      const params = {
        page: requestedPage,
        limit,
        ...(search && { search }),
        ...(typeFilter && { type: typeFilter }),
        ...(categoryFilter && { category: categoryFilter }),
        ...(taskFilter && { task: taskFilter }),
      };
      const res = await getProjectFiles(projectId, params);
      if (res?.success) {
        const data = res.data || {};
        setItems(Array.isArray(data.files) ? data.files : []);
        setTotal(data.total ?? 0);
        setPages(data.pages ?? 1);
      } else {
        setItems([]);
        setError(res?.message || "Unable to load files");
        toast.error(res?.message || "Unable to load files");
      }
    } catch (err) {
      const status = err?.response?.status;
      const message = err?.response?.data?.message || "Unable to load files";
      setItems([]);
      if (status === 403 || status === 404) {
        setError("You do not have access to these files, or they are unavailable.");
      } else {
        setError(message);
      }
      toast.error(message);
    } finally {
      setLoading(false);
    }
  }, [projectId, page, limit, search, typeFilter, categoryFilter, taskFilter]);

  useEffect(() => {
    loadFiles(1);
    setPage(1);
  }, [projectId, search, typeFilter, categoryFilter, taskFilter]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (page > 1) loadFiles(page);
  }, [page]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (searchTimer.current) clearTimeout(searchTimer.current);
    searchTimer.current = setTimeout(() => {
      setSearch(searchInput.trim());
    }, 350);
    return () => clearTimeout(searchTimer.current);
  }, [searchInput]);

  const handleDelete = async () => {
    if (!deleteTarget) return;
    try {
      const res = await deleteProjectFile(projectId, deleteTarget._id);
      if (res?.success) {
        toast.success(deleteTarget.type === "link" ? "Link removed" : "File deleted");
        setDeleteTarget(null);
        await loadFiles(page);
      } else {
        toast.error(res?.message || "Delete failed");
      }
    } catch (err) {
      toast.error(err?.response?.data?.message || "Delete failed");
    }
  };

  const refresh = () => {
    setPage(1);
    loadFiles(1);
  };

  return (
    <section className="space-y-3">
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="grid flex-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <div className="relative sm:col-span-2 xl:col-span-1">
            <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
            <input
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Search files & links"
              className="w-full rounded-lg border border-slate-300 bg-white py-2 pl-9 pr-3 text-sm outline-none focus:border-blue-500"
            />
          </div>
          <select
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value)}
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-700"
          >
            <option value="">All types</option>
            <option value="file">Files</option>
            <option value="link">Links</option>
          </select>
          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-700"
          >
            <option value="">All categories</option>
            {fileCategoryOptions.map((c) => <option key={c} value={c}>{c}</option>)}
          </select>
          <select
            value={taskFilter}
            onChange={(e) => setTaskFilter(e.target.value)}
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-700"
          >
            <option value="">All (project + tasks)</option>
            <option value="none">Project-level only</option>
            {tasks.map((t) => (
              <option key={t._id} value={t._id}>{t.title}</option>
            ))}
          </select>
        </div>
        <div className="flex shrink-0 flex-wrap gap-2">
          <button
            type="button"
            onClick={onOpenUpload}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            <Upload size={16} />
            Upload Files
          </button>
          <button
            type="button"
            onClick={onOpenLink}
            className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-3 py-2 text-sm font-medium text-white hover:bg-blue-700"
          >
            <Link2 size={16} />
            Add Link
          </button>
        </div>
      </div>

      {loading ? (
        <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
          <Loader2 className="mx-auto mb-2 h-5 w-5 animate-spin text-slate-400" />
          Loading filesâ€¦
        </div>
      ) : error ? (
        <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-600">{error}</div>
      ) : items.length === 0 ? (
        <div className="rounded-xl border border-slate-200 bg-white p-8 text-center">
          <p className="text-sm text-slate-500">No files or links yet</p>
          <div className="mt-4 flex justify-center gap-2">
            <button type="button" onClick={onOpenUpload} className="inline-flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50">
              <Upload size={16} /> Upload Files
            </button>
            <button type="button" onClick={onOpenLink} className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-3 py-2 text-sm font-medium text-white hover:bg-blue-700">
              <Link2 size={16} /> Add Link
            </button>
          </div>
        </div>
      ) : (
        <>
          <div className="space-y-2">
            {items.map((item) => (
              <FileLinkRow
                key={item._id}
                item={item}
                currentUser={currentUser}
                isAdmin={isAdmin}
                onDelete={setDeleteTarget}
              />
            ))}
          </div>
          {pages > 1 && (
            <div className="flex items-center justify-between gap-3 pt-2 text-sm text-slate-600">
              <span>{total} item{total === 1 ? "" : "s"}</span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={page <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  className="rounded-lg border border-slate-200 px-3 py-1.5 disabled:opacity-40"
                >
                  Previous
                </button>
                <span>Page {page} of {pages}</span>
                <button
                  type="button"
                  disabled={page >= pages}
                  onClick={() => setPage((p) => Math.min(pages, p + 1))}
                  className="rounded-lg border border-slate-200 px-3 py-1.5 disabled:opacity-40"
                >
                  Next
                </button>
              </div>
            </div>
          )}
        </>
      )}

      <ConfirmDeleteModal
        open={!!deleteTarget}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleDelete}
        title={deleteTarget?.type === "link" ? "Remove link" : "Delete file"}
        message={
          deleteTarget?.type === "link"
            ? "Remove this link from the project?"
            : "Delete this file? It will be removed permanently."
        }
        confirmLabel={deleteTarget?.type === "link" ? "Remove" : "Delete"}
      />

      {/* expose refresh via ref pattern â€” parent calls via key or callback */}
      <span className="hidden" data-refresh={refresh} />
    </section>
  );
};

/* â”€â”€â”€ Note form modal (create / edit) â”€â”€â”€ */
const NoteFormModal = ({ open, mode, note, projectId, tasks = [], lockedTaskId = null, onClose, onSuccess }) => {
  const [title, setTitle] = useState("");
  const [content, setContent] = useState("");
  const [taskId, setTaskId] = useState("");
  const [isPinned, setIsPinned] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [contentError, setContentError] = useState("");

  useEffect(() => {
    if (!open) return;
    if (mode === "edit" && note) {
      setTitle(note.title || "");
      setContent(note.content || "");
      setTaskId(note.task?._id || note.task || lockedTaskId || "");
      setIsPinned(Boolean(note.isPinned));
    } else {
      setTitle("");
      setContent("");
      setTaskId(lockedTaskId || "");
      setIsPinned(false);
    }
    setContentError("");
    setSubmitting(false);
  }, [open, mode, note, lockedTaskId]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    const trimmedContent = (content || "").trim();
    if (!trimmedContent) {
      setContentError("Content is required.");
      return;
    }
    if (trimmedContent.length > NOTE_CONTENT_MAX) {
      setContentError(`Content must be at most ${NOTE_CONTENT_MAX.toLocaleString()} characters.`);
      return;
    }
    if ((title || "").length > NOTE_TITLE_MAX) {
      toast.error(`Title must be at most ${NOTE_TITLE_MAX} characters.`);
      return;
    }
    setContentError("");
    setSubmitting(true);
    try {
      if (mode === "edit" && note?._id) {
        const payload = {
          title: (title || "").trim() || "",
          content: trimmedContent,
          isPinned: Boolean(isPinned),
          taskId: taskId ? taskId : null,
        };
        const res = await updateProjectNote(projectId, note._id, payload);
        if (res?.success) {
          toast.success("Note updated");
          onSuccess?.();
          onClose();
        } else {
          toast.error(res?.message || "Unable to update note");
        }
      } else {
        const payload = {
          title: (title || "").trim() || undefined,
          content: trimmedContent,
          isPinned: Boolean(isPinned) || undefined,
          taskId: taskId || undefined,
        };
        const res = await createProjectNote(projectId, payload);
        if (res?.success) {
          toast.success("Note added");
          onSuccess?.();
          onClose();
        } else {
          toast.error(res?.message || "Unable to create note");
        }
      }
    } catch (err) {
      const status = err?.response?.status;
      const message = err?.response?.data?.message;
      if (status === 404) {
        toast.error(message || "Note not found");
        onSuccess?.();
        onClose();
      } else {
        toast.error(message || (mode === "edit" ? "Unable to update note" : "Unable to create note"));
      }
    } finally {
      setSubmitting(false);
    }
  };

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
      <div className="flex max-h-[90vh] w-full max-w-lg flex-col overflow-hidden rounded-2xl bg-white shadow-2xl">
        <div className="mb-4 flex shrink-0 items-center justify-between px-6 pt-6">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-slate-400">My notes</p>
            <h2 className="mt-1 text-xl font-semibold text-slate-800">{mode === "edit" ? "Edit note" : "Add note"}</h2>
          </div>
          <button type="button" onClick={onClose} className="rounded-lg border border-slate-200 px-2 py-1 text-slate-500 hover:bg-slate-50">Close</button>
        </div>

        <form onSubmit={handleSubmit} className="flex min-h-0 flex-1 flex-col">
          <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-6 pb-4">
            <label className="block text-sm text-slate-700">
              <span className="mb-1 block font-medium">Title <span className="font-normal text-slate-400">(optional)</span></span>
              <input
                value={title}
                maxLength={NOTE_TITLE_MAX}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Untitled note"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 focus:border-blue-500 focus:outline-none"
              />
              <span className="mt-1 block text-xs text-slate-400">{title.length}/{NOTE_TITLE_MAX}</span>
            </label>

            <label className="block text-sm text-slate-700">
              <span className="mb-1 block font-medium">Content</span>
              <textarea
                required
                rows={8}
                value={content}
                maxLength={NOTE_CONTENT_MAX}
                onChange={(e) => { setContent(e.target.value); setContentError(""); }}
                placeholder="Write your private noteâ€¦"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 font-normal focus:border-blue-500 focus:outline-none"
              />
              <div className="mt-1 flex items-center justify-between gap-2">
                {contentError ? <span className="text-xs text-red-600">{contentError}</span> : <span />}
                <span className="text-xs text-slate-400">{content.length.toLocaleString()}/{NOTE_CONTENT_MAX.toLocaleString()}</span>
              </div>
            </label>

            <label className="block text-sm text-slate-700">
              <span className="mb-1 block font-medium">Task</span>
              <select
                value={taskId}
                disabled={Boolean(lockedTaskId)}
                onChange={(e) => setTaskId(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 focus:border-blue-500 focus:outline-none disabled:bg-slate-100"
              >
                <option value="">Whole project</option>
                {tasks.map((t) => <option key={t._id} value={t._id}>{t.title}</option>)}
              </select>
              {lockedTaskId && <span className="mt-1 block text-xs text-slate-500">Linked to this task.</span>}
            </label>

            <label className="flex cursor-pointer items-center gap-2 text-sm text-slate-700">
              <input
                type="checkbox"
                checked={isPinned}
                onChange={(e) => setIsPinned(e.target.checked)}
                className="h-4 w-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500"
              />
              Pin this note
            </label>
          </div>

          <div className="sticky bottom-0 flex shrink-0 justify-end gap-3 border-t border-slate-200 bg-white px-6 py-4">
            <button type="button" onClick={onClose} disabled={submitting} className="rounded-lg border border-slate-200 px-4 py-2 text-sm text-slate-600 hover:bg-slate-50 disabled:opacity-50">Cancel</button>
            <button type="submit" disabled={submitting} className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-50">
              {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
              {submitting ? "Savingâ€¦" : mode === "edit" ? "Save note" : "Add note"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

/* â”€â”€â”€ Note card â”€â”€â”€ */
const NoteCard = ({ note, onEdit, onDelete, onTogglePin, pinningId }) => {
  const [expanded, setExpanded] = useState(false);
  const content = note.content || "";
  const lines = content.split(/\r?\n/);
  const isLong = lines.length > 3 || content.length > 280;
  const preview = isLong && !expanded
    ? lines.slice(0, 3).join("\n").slice(0, 280) + (content.length > 280 || lines.length > 3 ? "â€¦" : "")
    : content;

  return (
    <div className="rounded-lg border border-slate-200 bg-white p-4">
      <div className="flex items-start justify-between gap-3">
        <button type="button" onClick={() => setExpanded((v) => !v)} className="min-w-0 flex-1 text-left">
          <div className="flex flex-wrap items-center gap-2">
            {note.isPinned ? (
              <Pin className="h-3.5 w-3.5 shrink-0 fill-amber-500 text-amber-500" aria-label="Pinned" />
            ) : null}
            <p className="truncate text-sm font-semibold text-slate-800">{note.title?.trim() || "Untitled note"}</p>
            {note.task?.title ? (
              <span className="inline-flex max-w-[160px] truncate rounded-full bg-blue-50 px-2 py-0.5 text-[10px] font-medium text-blue-700" title={note.task.title}>
                {note.task.title}
              </span>
            ) : (
              <span className="inline-flex rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-medium text-slate-600">Project</span>
            )}
          </div>
          <p className="mt-2 whitespace-pre-wrap break-words text-sm leading-5 text-slate-600">{preview || "â€”"}</p>
          {isLong && (
            <span className="mt-1 inline-block text-xs font-medium text-blue-600">{expanded ? "Show less" : "Show more"}</span>
          )}
          <p className="mt-2 text-xs text-slate-400">Edited {formatDateTime(note.updatedAt || note.createdAt)}</p>
        </button>
        <div className="flex shrink-0 items-center gap-1">
          <button
            type="button"
            title={note.isPinned ? "Unpin" : "Pin"}
            aria-label={note.isPinned ? "Unpin note" : "Pin note"}
            disabled={pinningId === note._id}
            onClick={() => onTogglePin(note)}
            className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-slate-200 text-slate-600 hover:bg-slate-50 disabled:opacity-50"
          >
            {pinningId === note._id ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : note.isPinned ? <PinOff size={14} /> : <Pin size={14} />}
          </button>
          <button
            type="button"
            title="Edit note"
            aria-label="Edit note"
            onClick={() => onEdit(note)}
            className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-slate-200 text-slate-600 hover:bg-slate-50"
          >
            <Pencil size={14} />
          </button>
          <button
            type="button"
            title="Delete note"
            aria-label="Delete note"
            onClick={() => onDelete(note)}
            className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-red-200 bg-red-50 text-red-600 hover:bg-red-100"
          >
            <Trash2 size={14} />
          </button>
        </div>
      </div>
    </div>
  );
};

const ProjectDetailsModal = ({
  open,
  onClose,
  projectInfo,
  memberCount,
  members = [],
  canManage = false,
  showMyTasks = false,
  taskStats = [],
  taskStatTotal = 0,
  onAddMembers,
  onRemoveMember,
}) => {
  const [tab, setTab] = useState("overview");
  const [search, setSearch] = useState("");
  const [removeTarget, setRemoveTarget] = useState(null);
  const [removing, setRemoving] = useState(false);

  useEffect(() => {
    if (open) {
      setTab("overview");
      setSearch("");
      setRemoveTarget(null);
    }
  }, [open]);

  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => {
      if (e.key === "Escape" && !removeTarget) onClose();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open, removeTarget, onClose]);

  if (!open) return null;

  const manager = projectInfo?.manager || null;
  const managerId = String(manager?._id || "");

  const memberRows = members
    .map((member) => {
      const person = member.user || member;
      return {
        id: String(person._id || member._id || ""),
        name: person.name || member.name || "Member",
        role: person.role || member.role || "Employee",
        employeeId: person.employeeId || member.employeeId || "",
      };
    })
    .filter((row) => row.id && row.id !== managerId)
    .filter((row) =>
      `${row.name} ${row.employeeId} ${row.role}`
        .toLowerCase()
        .includes(search.trim().toLowerCase()),
    );

  const totalMembers = memberCount ?? memberRows.length;

  const confirmRemove = async () => {
    if (!removeTarget) return;
    try {
      setRemoving(true);
      await onRemoveMember(removeTarget.id);
    } finally {
      setRemoving(false);
      setRemoveTarget(null);
    }
  };

  const tabs = [
    { key: "overview", label: "Overview" },
    { key: "members", label: `Members (${totalMembers})` },
  ];

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center bg-slate-900/50 p-4"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl">
        {/* â”€â”€ Header â”€â”€ */}
        <div className="flex shrink-0 items-start justify-between gap-3 border-b border-slate-100 px-6 pt-6 pb-4">
          <div className="min-w-0">
            <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-slate-400">
              Project details
            </p>
            <p className="mt-1 text-xs font-medium text-slate-500">
              {projectInfo?.code || "â€”"}
            </p>
            <h2 className="mt-0.5 truncate text-xl font-semibold text-slate-800">
              {projectInfo?.name}
            </h2>
            <div className="mt-2 flex flex-wrap items-center gap-1.5">
              <StatusBadge value={projectInfo?.status} />
              <PriorityBadge value={projectInfo?.priority} />
              {projectInfo?.myRole && (
                <span className="rounded-full bg-slate-100 px-2.5 py-1 text-[11px] font-semibold capitalize text-slate-700">
                  {projectInfo.myRole}
                </span>
              )}
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="shrink-0 rounded-lg border border-slate-200 p-1.5 text-slate-500 hover:bg-slate-50"
          >
            <X size={16} />
          </button>
        </div>

        {/* â”€â”€ Tabs â”€â”€ */}
        <div className="shrink-0 border-b border-slate-200 px-6">
          <div className="flex gap-5">
            {tabs.map((t) => (
              <button
                key={t.key}
                type="button"
                onClick={() => setTab(t.key)}
                className={`border-b-2 px-1 py-3 text-sm font-medium ${
                  tab === t.key
                    ? "border-blue-600 text-blue-700"
                    : "border-transparent text-slate-500 hover:text-slate-700"
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>
        </div>

        {/* â”€â”€ Body â”€â”€ */}
        <div className="min-h-0 flex-1 overflow-y-auto px-6 py-5">
          {tab === "overview" ? (
            <div className="space-y-5">
              <div className="grid gap-3 sm:grid-cols-2">
                {[
                  {
                    label: "Manager",
                    value: manager?.name || "-",
                    sub: manager?.employeeId || "",
                  },
                  { label: "Department", value: projectInfo?.department || "-" },
                  {
                    label: "Dates",
                    value: `${formatDate(projectInfo?.startDate)} â€“ ${formatDate(projectInfo?.endDate)}`,
                  },
                  {
                    label: "Assignment",
                    value: projectInfo?.assignmentType || "specific",
                    capitalize: true,
                  },
                ].map((item) => (
                  <div
                    key={item.label}
                    className="rounded-lg border border-slate-100 bg-slate-50 px-3 py-2.5"
                  >
                    <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                      {item.label}
                    </p>
                    <p
                      className={`mt-1 text-sm font-medium text-slate-700 ${
                        item.capitalize ? "capitalize" : ""
                      }`}
                    >
                      {item.value}
                    </p>
                    {item.sub && (
                      <p className="text-xs text-slate-500">{item.sub}</p>
                    )}
                  </div>
                ))}
              </div>

              <div>
                <p className="mb-1 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                  Description
                </p>
                <p className="text-sm leading-6 text-slate-600">
                  {projectInfo?.description ||
                    "No project description added yet."}
                </p>
              </div>

              {showMyTasks && (
                <div className="rounded-lg border border-slate-200 p-4">
                  <div className="mb-3 flex items-center justify-between gap-3">
                    <h3 className="text-sm font-semibold text-slate-700">
                      My tasks
                    </h3>
                    <span className="text-xs text-slate-500">
                      {taskStatTotal} total
                    </span>
                  </div>
                  {taskStats.length === 0 ? (
                    <p className="text-sm text-slate-500">
                      No tasks assigned yet.
                    </p>
                  ) : (
                    <div className="flex flex-wrap gap-2">
                      {taskStats.map((item) => (
                        <div
                          key={item._id}
                          className="flex items-center gap-2 rounded-lg bg-slate-50 px-3 py-2"
                        >
                          <StatusBadge value={item._id} />
                          <span className="text-sm font-semibold text-slate-700">
                            {item.count}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          ) : (
            <div className="space-y-3">
              {projectInfo?.assignmentType === "all" && (
                <div className="rounded-lg border border-blue-200 bg-blue-50 px-4 py-3 text-sm text-blue-800">
                  All employees are included in this project.
                </div>
              )}

              <div className="flex items-center gap-2">
                <div className="relative flex-1">
                  <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                  <input
                    type="search"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Search members"
                    className="w-full rounded-lg border border-slate-300 bg-transparent py-2 pl-9 pr-3 text-sm outline-none focus:border-blue-500"
                  />
                </div>
                {canManage && (
                  <button
                    type="button"
                    onClick={onAddMembers}
                    className="inline-flex shrink-0 items-center gap-2 rounded-lg bg-blue-600 px-3 py-2 text-sm font-medium text-white hover:bg-blue-700"
                  >
                    <UserPlus size={15} />
                    Add members
                  </button>
                )}
              </div>

              {manager && (
                <div className="flex items-center justify-between gap-3 rounded-lg border border-slate-200 bg-white px-3 py-2.5">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-slate-800">
                      {manager.name}
                    </p>
                    <p className="truncate text-xs text-slate-500">
                      {[manager.employeeId, manager.designation]
                        .filter(Boolean)
                        .join(" Â· ") || "Project manager"}
                    </p>
                  </div>
                  <span className="shrink-0 rounded-full bg-blue-50 px-2.5 py-1 text-[11px] font-semibold text-blue-700">
                    Manager
                  </span>
                </div>
              )}

              {memberRows.length === 0 ? (
                <p className="rounded-lg border border-slate-200 bg-white p-6 text-center text-sm text-slate-500">
                  {search
                    ? "No members match your search."
                    : "No members assigned yet."}
                </p>
              ) : (
                memberRows.map((row) => (
                  <div
                    key={row.id}
                    className="flex items-center justify-between gap-3 rounded-lg border border-slate-200 bg-white px-3 py-2.5"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-slate-800">
                        {row.name}
                      </p>
                      <p className="truncate text-xs capitalize text-slate-500">
                        {[row.employeeId, row.role].filter(Boolean).join(" Â· ")}
                      </p>
                    </div>
                    {canManage && (
                      <button
                        type="button"
                        onClick={() => setRemoveTarget(row)}
                        className="inline-flex shrink-0 items-center gap-1.5 rounded-md border border-red-200 bg-red-50 px-2.5 py-1.5 text-xs font-medium text-red-600 hover:bg-red-100"
                      >
                        <Trash2 size={13} />
                        Remove
                      </button>
                    )}
                  </div>
                ))
              )}
            </div>
          )}
        </div>

        {/* â”€â”€ Footer â”€â”€ */}
        <div className="flex shrink-0 items-center justify-between gap-3 border-t border-slate-100 bg-white px-6 py-4">
          <p className="text-xs text-slate-500">
            {tab === "members" ? (
              <>
                <span className="font-semibold text-slate-700">
                  {memberRows.length}
                </span>{" "}
                member{memberRows.length === 1 ? "" : "s"}
                {search.trim() ? " matching search" : ""}
              </>
            ) : (
              <>
                <span className="font-semibold text-slate-700">
                  {totalMembers}
                </span>{" "}
                project member{totalMembers === 1 ? "" : "s"}
              </>
            )}
          </p>
          <div className="flex gap-2">
            {canManage && tab === "members" && (
              <button
                type="button"
                onClick={onAddMembers}
                className="inline-flex items-center gap-2 rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
              >
                <UserPlus size={15} />
                Add members
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700"
            >
              Close
            </button>
          </div>
        </div>
      </div>

      <ConfirmDeleteModal
        open={!!removeTarget}
        onClose={() => !removing && setRemoveTarget(null)}
        onConfirm={confirmRemove}
        title="Remove member"
        message={`Remove ${removeTarget?.name || "this member"} from the project? They will lose access to the project's tasks.`}
        confirmLabel="Remove"
      />
    </div>
  );
};

/* â”€â”€â”€ My Notes tab panel â”€â”€â”€ */
const ProjectNotesPanel = ({ projectId, tasks, onOpenCreate, onOpenEdit }) => {
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [page, setPage] = useState(1);
  const [limit] = useState(10);
  const [pages, setPages] = useState(1);
  const [total, setTotal] = useState(0);
  const [searchInput, setSearchInput] = useState("");
  const [search, setSearch] = useState("");
  const [taskFilter, setTaskFilter] = useState("");
  const [pinnedOnly, setPinnedOnly] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [pinningId, setPinningId] = useState(null);
  const searchTimer = useRef(null);

  const loadNotes = useCallback(async (requestedPage = page) => {
    try {
      setLoading(true);
      setError("");
      const params = {
        page: requestedPage,
        limit,
        ...(search && { search }),
        ...(taskFilter && { task: taskFilter }),
        ...(pinnedOnly && { pinned: true }),
      };
      const res = await getProjectNotes(projectId, params);
      if (res?.success) {
        const data = res.data || {};
        setItems(Array.isArray(data.notes) ? data.notes : []);
        setTotal(data.total ?? 0);
        setPages(data.pages ?? 1);
      } else {
        setItems([]);
        setError(res?.message || "Unable to load notes");
        toast.error(res?.message || "Unable to load notes");
      }
    } catch (err) {
      const status = err?.response?.status;
      const message = err?.response?.data?.message || "Unable to load notes";
      setItems([]);
      setError(status === 403 || status === 404
        ? "You do not have access to these notes, or they are unavailable."
        : message);
      toast.error(message);
    } finally {
      setLoading(false);
    }
  }, [projectId, page, limit, search, taskFilter, pinnedOnly]);

  useEffect(() => {
    loadNotes(1);
    setPage(1);
  }, [projectId, search, taskFilter, pinnedOnly]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (page > 1) loadNotes(page);
  }, [page]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (searchTimer.current) clearTimeout(searchTimer.current);
    searchTimer.current = setTimeout(() => setSearch(searchInput.trim()), 350);
    return () => clearTimeout(searchTimer.current);
  }, [searchInput]);

  const handleTogglePin = async (note) => {
    try {
      setPinningId(note._id);
      const res = await updateProjectNote(projectId, note._id, { isPinned: !note.isPinned });
      if (res?.success) {
        toast.success(note.isPinned ? "Note unpinned" : "Note pinned");
        await loadNotes(page);
      } else {
        toast.error(res?.message || "Unable to update pin");
      }
    } catch (err) {
      const status = err?.response?.status;
      if (status === 404) {
        toast.error("Note not found");
        await loadNotes(page);
      } else {
        toast.error(err?.response?.data?.message || "Unable to update pin");
      }
    } finally {
      setPinningId(null);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    try {
      const res = await deleteProjectNote(projectId, deleteTarget._id);
      if (res?.success) {
        toast.success("Note deleted");
        setDeleteTarget(null);
        await loadNotes(page);
      } else {
        toast.error(res?.message || "Delete failed");
      }
    } catch (err) {
      const status = err?.response?.status;
      if (status === 404) {
        toast.error("Note not found");
        setDeleteTarget(null);
        await loadNotes(page);
      } else {
        toast.error(err?.response?.data?.message || "Delete failed");
      }
    }
  };

  return (
    <section className="space-y-3">
      <div className="flex items-start gap-2 text-xs text-slate-500">
        <Lock className="mt-0.5 h-3.5 w-3.5 shrink-0" />
        <span>Only you can see these notes</span>
      </div>

      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="grid flex-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
          <div className="relative sm:col-span-2 xl:col-span-1">
            <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
            <input
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Search notes"
              className="w-full rounded-lg border border-slate-300 bg-white py-2 pl-9 pr-3 text-sm outline-none focus:border-blue-500"
            />
          </div>
          <select
            value={taskFilter}
            onChange={(e) => setTaskFilter(e.target.value)}
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-700"
          >
            <option value="">All (project + tasks)</option>
            <option value="none">Whole project only</option>
            {tasks.map((t) => (
              <option key={t._id} value={t._id}>{t.title}</option>
            ))}
          </select>
          <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-700">
            <input
              type="checkbox"
              checked={pinnedOnly}
              onChange={(e) => setPinnedOnly(e.target.checked)}
              className="h-4 w-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500"
            />
            Pinned only
          </label>
        </div>
        <button
          type="button"
          onClick={onOpenCreate}
          className="inline-flex shrink-0 items-center gap-2 rounded-lg bg-blue-600 px-3 py-2 text-sm font-medium text-white hover:bg-blue-700"
        >
          <Plus size={16} />
          Add Note
        </button>
      </div>

      {loading ? (
        <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
          <Loader2 className="mx-auto mb-2 h-5 w-5 animate-spin text-slate-400" />
          Loading notesâ€¦
        </div>
      ) : error ? (
        <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-600">{error}</div>
      ) : items.length === 0 ? (
        <div className="rounded-xl border border-slate-200 bg-white p-8 text-center">
          <StickyNote className="mx-auto h-8 w-8 text-slate-300" />
          <p className="mt-2 text-sm text-slate-500">No notes yet. Add a note to keep track of things for this project.</p>
          <button type="button" onClick={onOpenCreate} className="mt-4 inline-flex items-center gap-2 rounded-lg bg-blue-600 px-3 py-2 text-sm font-medium text-white hover:bg-blue-700">
            <Plus size={16} /> Add Note
          </button>
        </div>
      ) : (
        <>
          <div className="space-y-2">
            {items.map((note) => (
              <NoteCard
                key={note._id}
                note={note}
                pinningId={pinningId}
                onEdit={onOpenEdit}
                onDelete={setDeleteTarget}
                onTogglePin={handleTogglePin}
              />
            ))}
          </div>
          {pages > 1 && (
            <div className="flex items-center justify-between gap-3 pt-2 text-sm text-slate-600">
              <span>{total} note{total === 1 ? "" : "s"}</span>
              <div className="flex items-center gap-2">
                <button type="button" disabled={page <= 1} onClick={() => setPage((p) => Math.max(1, p - 1))} className="rounded-lg border border-slate-200 px-3 py-1.5 disabled:opacity-40">Previous</button>
                <span>Page {page} of {pages}</span>
                <button type="button" disabled={page >= pages} onClick={() => setPage((p) => Math.min(pages, p + 1))} className="rounded-lg border border-slate-200 px-3 py-1.5 disabled:opacity-40">Next</button>
              </div>
            </div>
          )}
        </>
      )}

      <ConfirmDeleteModal
        open={!!deleteTarget}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleDelete}
        title="Delete note"
        message="Delete this note? This cannot be undone."
        confirmLabel="Delete"
      />
    </section>
  );
};

const ProjectDetailPage = () => {
  const { projectId } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();

  const [project, setProject] = useState(null);
  const [projectError, setProjectError] = useState("");
  const [tasks, setTasks] = useState([]);
  const [statuses, setStatuses] = useState([]);
  const [canManageStatuses, setCanManageStatuses] = useState(false);
  const [members, setMembers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [tasksLoading, setTasksLoading] = useState(true);

  const [activeTab, setActiveTab] = useState("tasks");
  const [taskFilters, setTaskFilters] = useState({ status: "", priority: "", search: "", showSubtasks: false });
  const [taskPage, setTaskPage] = useState(1);
  const [taskPages, setTaskPages] = useState(1);
  const [taskTotal, setTaskTotal] = useState(0);

  const [taskModal, setTaskModal] = useState({
    open: false,
    mode: "create",
    task: null,
    parentTask: null,
    hideParentSelect: false,
  });
  const [taskDelete, setTaskDelete] = useState(null);
  const [deletingTask, setDeletingTask] = useState(false);
  const [viewTaskId, setViewTaskId] = useState(null);
  const [taskDetailRefreshToken, setTaskDetailRefreshToken] = useState(0);

  const [editProjectOpen, setEditProjectOpen] = useState(false);
  const [membersModalOpen, setMembersModalOpen] = useState(false);
  const [statusesModalOpen, setStatusesModalOpen] = useState(false);
  const [detailsOpen, setDetailsOpen] = useState(false);

  // Files & Links
  const [uploadModalOpen, setUploadModalOpen] = useState(false);
  const [linkModalOpen, setLinkModalOpen] = useState(false);
  const [filesPanelKey, setFilesPanelKey] = useState(0);
  const [lockedTaskForFiles, setLockedTaskForFiles] = useState(null);

  // My Notes
  const [noteModal, setNoteModal] = useState({ open: false, mode: "create", note: null });
  const [notesPanelKey, setNotesPanelKey] = useState(0);
  const [lockedTaskForNotes, setLockedTaskForNotes] = useState(null);

  const loadProject = useCallback(async () => {
    try {
      const res = await getProjectById(projectId);
      if (res?.success) {
        const data = res.data || {};
        setProject({
          ...data,
          project: data.project || data,
          taskStats: data.taskStats || [],
          memberCount: data.memberCount ?? data.project?.members?.length ?? 0,
        });
        setProjectError("");
      } else {
        const message = res?.message || "Unable to load project";
        setProjectError(message);
        toast.error(message);
      }
    } catch (err) {
      const statusCode = err?.response?.status;
      const message = getErrorMessage(err, "Unable to load project");
      setProjectError(
        statusCode === 403 || statusCode === 404
          ? "This project is unavailable or you do not have access to it."
          : message,
      );
      toast.error(message);
    }
  }, [projectId]);

  const loadStatuses = useCallback(async () => {
    try {
      const res = await getProjectStatuses(projectId);
      if (res?.success) {
        setStatuses(res.data?.statuses || []);
        setCanManageStatuses(Boolean(res.data?.canManage));
      }
    } catch {
      // handled gracefully
    }
  }, [projectId]);

  const loadMembers = useCallback(async () => {
    try {
      const memberRes = await getProjectMembers(projectId);
      if (memberRes?.success === false) {
        setMembers([]);
        return;
      }
      setMembers(normalizeMemberList(memberRes?.data ?? memberRes));
    } catch {
      setMembers([]);
    }
  }, [projectId]);

  const loadTasks = useCallback(
    async (requestedPage = taskPage, { silent = false } = {}) => {
      if (!silent) setTasksLoading(true);
      try {
        const res = await getProjectTasks(projectId, {
          page: requestedPage,
          limit: 20,
          status: taskFilters.status || undefined,
          priority: taskFilters.priority || undefined,
          search: taskFilters.search.trim() || undefined,
          topLevel: taskFilters.showSubtasks ? undefined : true,
        });
        if (res?.success) {
          const data = res.data || {};
          setTasks(Array.isArray(data.tasks) ? data.tasks : []);
          setTaskPages(Math.max(1, Number(data.pages ?? 1)));
          setTaskTotal(Number(data.total ?? 0));
          if (Array.isArray(data.meta?.statuses)) {
            setStatuses(data.meta.statuses);
          }
        } else {
          setTasks([]);
          toast.error(res?.message || "Unable to load project tasks");
        }
      } catch (err) {
        setTasks([]);
        toast.error(getErrorMessage(err, "Unable to load project tasks"));
      } finally {
        setTasksLoading(false);
      }
    },
    [projectId, taskPage, taskFilters.status, taskFilters.priority, taskFilters.search, taskFilters.showSubtasks],
  );

  useEffect(() => {
    if (!projectId) return;
    let active = true;
    setLoading(true);
    Promise.all([loadProject(), loadStatuses(), loadMembers()]).finally(() => {
      if (active) setLoading(false);
    });
    return () => {
      active = false;
    };
  }, [projectId, loadProject, loadStatuses, loadMembers]);

  useEffect(() => {
    if (!projectId) return;
    loadTasks(taskPage);
  }, [projectId, taskPage, loadTasks]);

  const getStatusesForProject = useCallback(async () => statuses, [statuses]);

  const patchTask = useCallback((taskId, patch) => {
    setTasks((prev) =>
      prev.map((t) => (t._id === taskId ? { ...t, ...patch } : t)),
    );
  }, []);

  const handleToggleComplete = async (task) => {
    if (!task?._id || !task?.permissions?.canChangeStatus) return;
    const prevStatus = task.status;
    const isDone = normalizeStatus(prevStatus).kind === "done";
    const optimisticStatus = isDone
      ? { key: "pending", label: "Pending", color: "#0ea5e9", kind: "open" }
      : { key: "complete", label: "Complete", color: "#10b981", kind: "done" };
    patchTask(task._id, { status: optimisticStatus });
    try {
      const res = await toggleTaskComplete(task._id);
      if (res?.success) {
        patchTask(task._id, {
          ...(res.data?.task || {}),
          status: res.data?.status || optimisticStatus,
        });
        toast.success(
          (res.data?.status?.kind || optimisticStatus.kind) === "done"
            ? "Task completed"
            : "Task reopened",
        );
        loadTasks(taskPage, { silent: true });
      } else {
        patchTask(task._id, { status: prevStatus });
        toast.error(res?.message || "Unable to update task status");
      }
    } catch (err) {
      patchTask(task._id, { status: prevStatus });
      toast.error(getErrorMessage(err, "Unable to update task status"));
    }
  };

  const handleStatusChange = async (task, nextStatus) => {
    if (!task?._id || !nextStatus?.key) return;
    const prevStatus = task.status;
    patchTask(task._id, { status: nextStatus });
    try {
      const res = await updateTaskStatus(task._id, { status: nextStatus.key });
      if (res?.success) {
        patchTask(task._id, {
          ...(res.data?.task || {}),
          status: res.data?.status || nextStatus,
        });
        toast.success(`Moved to ${nextStatus.label}`);
        loadTasks(taskPage, { silent: true });
      } else {
        patchTask(task._id, { status: prevStatus });
        toast.error(res?.message || "Unable to update status");
      }
    } catch (err) {
      patchTask(task._id, { status: prevStatus });
      toast.error(getErrorMessage(err, "Unable to update status"));
    }
  };

  const handleDeleteTask = async () => {
    if (!taskDelete?._id) return;
    setDeletingTask(true);
    try {
      const res = await deleteTask(taskDelete._id);
      if (res?.success) {
        toast.success("Task archived");
        if (viewTaskId === taskDelete._id) setViewTaskId(null);
        setTaskDelete(null);
        await Promise.all([loadTasks(taskPage), loadProject()]);
      } else {
        toast.error(res?.message || "Delete failed");
      }
    } catch (err) {
      toast.error(getErrorMessage(err, "Delete failed"));
    } finally {
      setDeletingTask(false);
    }
  };

  const handleRemoveMember = async (userId) => {
    try {
      const res = await removeProjectMember(projectId, userId);
      if (res?.success) {
        toast.success("Member removed");
        loadMembers();
      } else {
        toast.error(res?.message || "Unable to remove member");
      }
    } catch (err) {
      toast.error(getErrorMessage(err, "Unable to remove member"));
    }
  };

  const refreshFilesPanel = () => {
    setFilesPanelKey((k) => k + 1);
    setTaskDetailRefreshToken((t) => t + 1);
  };

  const refreshNotesPanel = () => {
    setNotesPanelKey((k) => k + 1);
    setTaskDetailRefreshToken((t) => t + 1);
  };

  const openUploadForTask = (taskId) => {
    setLockedTaskForFiles(taskId || null);
    setUploadModalOpen(true);
  };

  const openLinkForTask = (taskId) => {
    setLockedTaskForFiles(taskId || null);
    setLinkModalOpen(true);
  };

  const openCreateNote = (taskId = null) => {
    setLockedTaskForNotes(taskId || null);
    setNoteModal({ open: true, mode: "create", note: null });
  };

  const openEditNote = (note) => {
    setLockedTaskForNotes(null);
    setNoteModal({ open: true, mode: "edit", note });
  };

  const normalizedMembers = useMemo(() => normalizeMemberList(members), [members]);

  const filesModals = (
    <>
      <UploadFilesModal
        open={uploadModalOpen}
        onClose={() => {
          setUploadModalOpen(false);
          setLockedTaskForFiles(null);
        }}
        onSuccess={refreshFilesPanel}
        projectId={projectId}
        tasks={tasks}
        lockedTaskId={lockedTaskForFiles}
      />
      <AddLinkModal
        open={linkModalOpen}
        onClose={() => {
          setLinkModalOpen(false);
          setLockedTaskForFiles(null);
        }}
        onSuccess={refreshFilesPanel}
        projectId={projectId}
        tasks={tasks}
        lockedTaskId={lockedTaskForFiles}
      />
      <NoteFormModal
        open={noteModal.open}
        mode={noteModal.mode}
        note={noteModal.note}
        projectId={projectId}
        tasks={tasks}
        lockedTaskId={lockedTaskForNotes}
        onClose={() => {
          setNoteModal({ open: false, mode: "create", note: null });
          setLockedTaskForNotes(null);
        }}
        onSuccess={refreshNotesPanel}
      />
    </>
  );

  if (loading) {
    return (
      <div className="p-6 text-sm text-slate-500 dark:text-zinc-400">
        Loading project details...
      </div>
    );
  }

  if (!project) {
    return (
      <div className="m-6 rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-600 dark:border-[#33333a] dark:bg-[#131316] dark:text-zinc-300">
        {projectError || "Project not found."}
        <button
          type="button"
          onClick={() => navigate("/my-tasks")}
          className="ml-2 font-medium text-blue-600 hover:underline dark:text-sky-400"
        >
          Back to My Tasks
        </button>
      </div>
    );
  }

  const projectInfo = project.project || project;
  const canManageProject = Boolean(project.canManage);
  const isAdmin = user?.role === "admin";
  const taskStats = project.taskStats || [];
  const taskStatTotal = taskStats.reduce(
    (total, item) => total + Number(item.count || 0),
    0,
  );
  const tabList = ["tasks", "files", "notes"];

  return (
    <div className="space-y-6 p-4 sm:p-6">
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex items-start gap-3">
          <button
            type="button"
            onClick={() => navigate(`/my-tasks?project=${projectId}`)}
            className="mt-1 inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 dark:border-[#33333a] dark:text-zinc-300 dark:hover:bg-[#1e1e23]"
            aria-label="Back to My Tasks"
          >
            <ArrowLeft size={16} />
          </button>
          <div className="min-w-0">
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-slate-400">
              Project · {projectInfo.code || "—"}
            </p>
            <div className="mt-1 flex flex-wrap items-center gap-2">
              <h1 className="text-2xl font-semibold text-slate-800 dark:text-zinc-100">
                {projectInfo.name}
              </h1>
              <StatusBadge value={projectInfo.status} />
              <PriorityBadge value={projectInfo.priority} />
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Link
            to={`/my-tasks?project=${projectId}`}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-200 px-3.5 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 dark:border-[#33333a] dark:text-zinc-200 dark:hover:bg-[#1e1e23]"
          >
            <ExternalLink size={15} />
            Open in My Tasks
          </Link>

          <button
            type="button"
            onClick={() => setDetailsOpen(true)}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-200 px-3.5 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 dark:border-[#33333a] dark:text-zinc-200 dark:hover:bg-[#1e1e23]"
          >
            <FolderKanban size={15} />
            Overview
          </button>

          {canManageStatuses && (
            <button
              type="button"
              onClick={() => setStatusesModalOpen(true)}
              className="inline-flex items-center gap-2 rounded-lg border border-slate-200 px-3.5 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 dark:border-[#33333a] dark:text-zinc-200 dark:hover:bg-[#1e1e23]"
            >
              <SlidersHorizontal size={15} />
              Statuses
            </button>
          )}

          {canManageProject && (
            <>
              <button
                type="button"
                onClick={() => setMembersModalOpen(true)}
                className="inline-flex items-center gap-2 rounded-lg border border-slate-200 px-3.5 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 dark:border-[#33333a] dark:text-zinc-200 dark:hover:bg-[#1e1e23]"
              >
                <Users size={15} />
                Members ({project.memberCount ?? normalizedMembers.length})
              </button>
              <button
                type="button"
                onClick={() => setEditProjectOpen(true)}
                className="inline-flex items-center gap-2 rounded-lg border border-slate-200 px-3.5 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 dark:border-[#33333a] dark:text-zinc-200 dark:hover:bg-[#1e1e23]"
              >
                <Pencil size={15} />
                Edit Project
              </button>
            </>
          )}

          <button
            type="button"
            onClick={() =>
              setTaskModal({ open: true, mode: "create", task: null })
            }
            className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-3.5 py-2 text-sm font-medium text-white hover:bg-blue-700"
          >
            <Plus size={16} />
            Create Task
          </button>
        </div>
      </div>

      <div className="border-b border-slate-200 dark:border-[#27272c]">
        <div className="flex gap-5">
          {tabList.map((tab) => (
            <button
              key={tab}
              type="button"
              onClick={() => setActiveTab(tab)}
              className={`border-b-2 px-1 py-3 text-sm font-medium capitalize ${
                activeTab === tab
                  ? "border-blue-600 text-blue-700 dark:border-sky-400 dark:text-sky-300"
                  : "border-transparent text-slate-500 hover:text-slate-700 dark:text-zinc-400 dark:hover:text-zinc-200"
              }`}
            >
              {tab === "files" ? "Files" : tab === "notes" ? "My Notes" : tab}
            </button>
          ))}
        </div>
      </div>

      {activeTab === "tasks" ? (
        <section className="space-y-3">
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <div className="relative sm:col-span-2 xl:col-span-1">
              <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
              <input
                value={taskFilters.search}
                onChange={(e) => {
                  setTaskPage(1);
                  setTaskFilters((prev) => ({ ...prev, search: e.target.value }));
                }}
                placeholder="Search tasks"
                className="w-full rounded-lg border border-slate-300 bg-white py-2 pl-9 pr-3 text-sm outline-none focus:border-blue-500 dark:border-[#33333a] dark:bg-[#131316]"
              />
            </div>
            <select
              value={taskFilters.status}
              onChange={(e) => {
                setTaskPage(1);
                setTaskFilters((prev) => ({ ...prev, status: e.target.value }));
              }}
              className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-700 dark:border-[#33333a] dark:bg-[#131316] dark:text-zinc-200"
            >
              <option value="">All statuses</option>
              {statuses.map((s) => (
                <option key={s.key} value={s.key}>
                  {s.label}
                </option>
              ))}
            </select>
            <select
              value={taskFilters.priority}
              onChange={(e) => {
                setTaskPage(1);
                setTaskFilters((prev) => ({ ...prev, priority: e.target.value }));
              }}
              className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-700 dark:border-[#33333a] dark:bg-[#131316] dark:text-zinc-200"
            >
              <option value="">All priorities</option>
              <option value="low">Low</option>
              <option value="medium">Medium</option>
              <option value="high">High</option>
              <option value="critical">Critical</option>
            </select>
            <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-700 dark:border-[#33333a] dark:bg-[#131316] dark:text-zinc-200">
              <input
                type="checkbox"
                checked={taskFilters.showSubtasks}
                onChange={(e) => {
                  setTaskPage(1);
                  setTaskFilters((prev) => ({ ...prev, showSubtasks: e.target.checked }));
                }}
                className="h-4 w-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500"
              />
              Show subtasks
            </label>
          </div>

          <TaskListView
            tasks={tasks}
            loading={tasksLoading}
            hasProject
            projectStatuses={statuses}
            getStatusesForProject={getStatusesForProject}
            onOpenTask={(t) => setViewTaskId(t._id)}
            onToggleComplete={handleToggleComplete}
            onStatusChange={handleStatusChange}
            onEditTask={(t) =>
              setTaskModal({ open: true, mode: "edit", task: t })
            }
            onAssignTask={(t) =>
              setTaskModal({ open: true, mode: "assign", task: t })
            }
            onDeleteTask={setTaskDelete}
          />

          {taskPages > 1 && (
            <Pagination
              pagination={{
                page: taskPage,
                limit: 20,
                total: taskTotal,
                totalPages: taskPages,
                hasNextPage: taskPage < taskPages,
                hasPreviousPage: taskPage > 1,
              }}
              onPageChange={setTaskPage}
            />
          )}
        </section>
      ) : activeTab === "files" ? (
        <ProjectFilesPanel
          key={filesPanelKey}
          projectId={projectId}
          tasks={tasks}
          currentUser={user}
          isAdmin={isAdmin}
          onOpenUpload={() => openUploadForTask(null)}
          onOpenLink={() => openLinkForTask(null)}
        />
      ) : (
        <ProjectNotesPanel
          key={notesPanelKey}
          projectId={projectId}
          tasks={tasks}
          onOpenCreate={() => openCreateNote(null)}
          onOpenEdit={openEditNote}
        />
      )}

      <ProjectFormModal
        isOpen={editProjectOpen}
        mode="edit"
        project={projectInfo}
        onClose={() => setEditProjectOpen(false)}
        onSuccess={() => {
          loadProject();
          loadMembers();
        }}
      />

      <ProjectMembersModal
        isOpen={membersModalOpen}
        project={projectInfo}
        canManage={canManageProject}
        onClose={() => setMembersModalOpen(false)}
        onMembersChanged={() => {
          loadProject();
          loadMembers();
          loadTasks(taskPage, { silent: true });
        }}
      />

      <ManageStatusesModal
        isOpen={statusesModalOpen}
        projectId={projectId}
        onClose={() => setStatusesModalOpen(false)}
        onStatusesChanged={() => {
          loadStatuses();
          loadTasks(taskPage, { silent: true });
          setTaskDetailRefreshToken((t) => t + 1);
        }}
      />

      <TaskFormModal
        isOpen={taskModal.open}
        mode={taskModal.mode}
        task={taskModal.task}
        parentTask={taskModal.parentTask}
        hideParentSelect={taskModal.hideParentSelect}
        projects={[projectInfo]}
        lockedProjectId={projectId}
        onClose={() =>
          setTaskModal({
            open: false,
            mode: "create",
            task: null,
            parentTask: null,
            hideParentSelect: false,
          })
        }
        onSuccess={() => {
          loadTasks(taskPage, { silent: true });
          loadProject();
          setTaskDetailRefreshToken((t) => t + 1);
        }}
      />

      <TaskDrawer
        taskId={viewTaskId}
        currentUser={user}
        projectCanManage={canManageProject}
        getStatusesForProject={getStatusesForProject}
        refreshToken={taskDetailRefreshToken}
        onClose={() => setViewTaskId(null)}
        onOpenTask={setViewTaskId}
        onEditTask={(t) =>
          setTaskModal({
            open: true,
            mode: "edit",
            task: t,
            parentTask: null,
            hideParentSelect: false,
          })
        }
        onAddSubtaskWithDetails={(parent) =>
          setTaskModal({
            open: true,
            mode: "create",
            task: null,
            parentTask: parent,
            hideParentSelect: false,
          })
        }
        onEditSubtask={(sub) =>
          setTaskModal({
            open: true,
            mode: "edit",
            task: sub,
            parentTask: null,
            hideParentSelect: true,
          })
        }
        onDeleteTask={setTaskDelete}
        onTaskUpdated={(id, patch) => {
          patchTask(id, patch);
          loadTasks(taskPage, { silent: true });
        }}
      />

      <ConfirmationModal
        isOpen={Boolean(taskDelete)}
        onClose={() => !deletingTask && setTaskDelete(null)}
        onConfirm={handleDeleteTask}
        loading={deletingTask}
        title="Archive Task"
        message={
          Number(taskDelete?.subtaskSummary?.total || 0) > 0
            ? `Archive "${taskDelete?.title}" and its ${taskDelete.subtaskSummary.total} subtask(s)?`
            : `Archive "${taskDelete?.title}"?`
        }
        confirmText="Archive"
        confirmVariant="danger"
      />

      {filesModals}

      <ProjectDetailsModal
        open={detailsOpen}
        onClose={() => setDetailsOpen(false)}
        projectInfo={projectInfo}
        memberCount={project.memberCount}
        members={normalizedMembers}
        canManage={canManageProject}
        showMyTasks={!canManageProject}
        taskStats={taskStats}
        taskStatTotal={taskStatTotal}
        onAddMembers={() => {
          setDetailsOpen(false);
          setMembersModalOpen(true);
        }}
        onRemoveMember={handleRemoveMember}
      />
    </div>
  );
};

export default ProjectDetailPage;
