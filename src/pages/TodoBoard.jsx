import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
    Plus,
    CalendarDays,
    Pencil,
    Clock3,
    CheckCircle2,
    Circle,
    ListTodo,
    Loader2,
    AlertCircle,
    RefreshCw,
    Trash2,
    LayoutGrid,
    Columns,
} from "lucide-react";
import { toast } from "react-toastify";
import { useAuth } from "../context/AuthContext";
import {
    getTodos,
    getUserTodosForAdmin,
    createTodo,
    updateTodo,
    updateTodoStatus,
    deleteTodo,
} from "../api/todoApi";
import TodoModal from "../components/TodoModal";
import TodoUserPicker from "../components/TodoUserPicker";
import ConfirmDeleteModal from "../components/ConfirmDeleteModal";

const columns = [
    {
        id: "pending",
        title: "Pending",
        icon: Circle,
        color: "slate",
        header: "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-200",
    },
    {
        id: "in_progress",
        title: "In Progress",
        icon: Clock3,
        color: "blue",
        header: "bg-blue-50 text-blue-700 dark:bg-blue-950/40 dark:text-blue-300",
    },
    {
        id: "completed",
        title: "Completed",
        icon: CheckCircle2,
        color: "green",
        header: "bg-green-50 text-green-700 dark:bg-green-950/30 dark:text-green-300",
    },
    {
        id: "cancelled",
        title: "Cancelled",
        icon: AlertCircle,
        color: "red",
        header: "bg-red-50 text-red-700 dark:bg-red-950/30 dark:text-red-300",
    },
];

const priorityStyles = {
    low: "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300",
    medium: "bg-blue-50 text-blue-700 dark:bg-blue-950/40 dark:text-blue-300",
    high: "bg-orange-50 text-orange-700 dark:bg-orange-950/40 dark:text-orange-300",
    urgent: "bg-red-50 text-red-700 dark:bg-red-950/40 dark:text-red-300",
};

const getId = (value) =>
    typeof value === "object" ? value?._id : value;

const getPersonName = (person) =>
    typeof person === "object" && person
        ? person.name || person.fullName || "Employee"
        : null;

const isSamePerson = (a, b) => {
    const x = getId(a);
    const y = getId(b);
    return Boolean(x && y) && String(x) === String(y);
};

const getAssignedName = (todo) => {
    const assigned = todo?.assignedTo;
    if (typeof assigned === "object" && assigned) {
        return assigned.name || assigned.fullName || "Employee";
    }
    return "Assigned to me";
};

const formatDate = (date) => {
    if (!date) return "";
    return new Date(date).toLocaleDateString("en-IN", {
        day: "2-digit",
        month: "short",
        year: "numeric",
    });
};

const getTodayDate = () => {
    const today = new Date();
    const year = today.getFullYear();
    const month = String(today.getMonth() + 1).padStart(2, "0");
    const day = String(today.getDate()).padStart(2, "0");

    return `${year}-${month}-${day}`;
};

const isOverdue = (date, status) => {
    if (!date || status === "completed" || status === "cancelled") {
        return false;
    }

    const due = new Date(date);
    due.setHours(23, 59, 59, 999);
    return due < new Date();
};

const TodoBoard = ({ assignSame }) => {
    const { user } = useAuth();
    const isAdmin = user?.role === "admin";
    const requestRef = useRef(0);
    const currentUserId = user?._id || user?.id;

    // Admin can edit any task; everyone else only tasks they created
    const canEdit = (todo) =>
        isAdmin ||
        (Boolean(currentUserId) &&
            String(getId(todo.createdBy)) === String(currentUserId));

    // Mirrors the backend rule: admin deletes any task; everyone else only
    // tasks they created for themselves.
    const canDelete = (todo) =>
        isAdmin ||
        (Boolean(currentUserId) &&
            String(getId(todo.createdBy)) === String(currentUserId) &&
            String(getId(todo.assignedTo)) === String(currentUserId));


    // Non-admin users always get assigned tasks for themselves.
    const shouldAssignSame = assignSame ?? !isAdmin;

    const [todos, setTodos] = useState([]);
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [modalOpen, setModalOpen] = useState(false);
    const [selectedTodo, setSelectedTodo] = useState(null);
    const [draggedTodo, setDraggedTodo] = useState(null);
    const [search, setSearch] = useState("");
    const [filterPriority, setFilterPriority] = useState("all");

    const [expandedTodos, setExpandedTodos] = useState({});

    // null = the logged-in admin's own tasks
    const [viewUser, setViewUser] = useState(null);

    const [debouncedSearch, setDebouncedSearch] = useState("");

    const [deleteTarget, setDeleteTarget] = useState(null);

    const [viewMode, setViewMode] = useState(
        () => localStorage.getItem("todoViewMode") || "grid"
    );
    const isRow = viewMode === "row";

    useEffect(() => {
        localStorage.setItem("todoViewMode", viewMode);
    }, [viewMode]);

    const toggleExpanded = (id) =>
        setExpandedTodos((prev) => ({ ...prev, [id]: !prev[id] }));

    const loadTodos = useCallback(async () => {
        const requestId = ++requestRef.current;

        try {
            setLoading(true);

            const params = {
                limit: 100,
                search: debouncedSearch,
                ...(filterPriority !== "all" ? { priority: filterPriority } : {}),
            };

            const response =
                isAdmin && viewUser?._id
                    ? await getUserTodosForAdmin(viewUser._id, params)
                    : await getTodos(params);

            if (requestId !== requestRef.current) return;

            if (response?.success) {
                const list =
                    response.todos ||
                    response.data?.todos ||
                    response.data ||
                    [];

                setTodos(Array.isArray(list) ? list : []);
            } else {
                toast.error(response?.message || "Unable to load tasks.");
            }
        } catch {
            if (requestId !== requestRef.current) return;
            toast.error("Unable to load tasks.");
        } finally {
            if (requestId === requestRef.current) setLoading(false);
        }
    }, [debouncedSearch, filterPriority, isAdmin, viewUser?._id]);

    useEffect(() => {
        loadTodos();
    }, [loadTodos]);

    // Wait 400 ms after the last keystroke before searching
    useEffect(() => {
        const timer = setTimeout(() => setDebouncedSearch(search.trim()), 400);
        return () => clearTimeout(timer);
    }, [search]);

    const groupedTodos = useMemo(() => {
        return columns.reduce((result, column) => {
            result[column.id] = todos.filter(
                (todo) => todo.status === column.id
            );
            return result;
        }, {});
    }, [todos]);

    const openCreateModal = () => {
        setSelectedTodo(null);
        setModalOpen(true);
    };

    const openEditModal = (todo) => {
        setSelectedTodo(todo);
        setModalOpen(true);
    };

    const closeModal = () => {
        if (saving) return;
        setModalOpen(false);
        setSelectedTodo(null);
    };

    const handleSaveTodo = async (payload) => {
        try {
            setSaving(true);

            const requestPayload = selectedTodo
                ? payload
                : {
                    ...payload,
                    dueDate: payload.dueDate || getTodayDate(),
                };

            const response = selectedTodo
                ? await updateTodo(selectedTodo._id, requestPayload)
                : await createTodo(requestPayload);

            if (!response?.success) {
                toast.error(response?.message || "Unable to save task.");
                return;
            }

            toast.success(
                selectedTodo
                    ? "Task updated successfully."
                    : "Task created successfully."
            );

            setModalOpen(false);
            setSelectedTodo(null);
            await loadTodos();
        } catch {
            toast.error("Something went wrong while saving the task.");
        } finally {
            setSaving(false);
        }
    };

    const handleStatusChange = async (todo, nextStatus) => {
        if (!todo?._id || todo.status === nextStatus) return;

        const previousStatus = todo.status;

        // Optimistic update
        setTodos((prev) =>
            prev.map((item) =>
                item._id === todo._id
                    ? { ...item, status: nextStatus }
                    : item
            )
        );

        try {
            const response = await updateTodoStatus(todo._id, {
                status: nextStatus,
            });

            if (!response?.success) {
                setTodos((prev) =>
                    prev.map((item) =>
                        item._id === todo._id
                            ? { ...item, status: previousStatus }
                            : item
                    )
                );
                toast.error(response?.message || "Unable to update task status.");
                return;
            }

            toast.success("Task status updated.");
        } catch {
            setTodos((prev) =>
                prev.map((item) =>
                    item._id === todo._id
                        ? { ...item, status: previousStatus }
                        : item
                )
            );
            toast.error("Unable to update task status.");
        }
    };

    const handleDrop = (status) => {
        if (!draggedTodo) return;

        handleStatusChange(draggedTodo, status);
        setDraggedTodo(null);
    };

    const handleDeleteTodo = async () => {
        const target = deleteTarget;
        if (!target?._id) return;

        try {
            const response = await deleteTodo(target._id);

            if (response?.success) {
                toast.success("Task deleted.");
                setTodos((prev) => prev.filter((item) => item._id !== target._id));
            } else {
                toast.error(response?.message || "Unable to delete task.");
            }
        } catch (error) {
            toast.error(
                error?.response?.data?.message || "Unable to delete task."
            );
        } finally {
            setDeleteTarget(null);
        }
    };

    return (
        <div className="flex h-full min-h-0 flex-col gap-5">
            {/* Header */}
            <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
                <div>
                    <div className="flex items-center gap-2">
                        <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-50 text-blue-600 dark:bg-blue-950/40 dark:text-blue-300">
                            <ListTodo size={21} />
                        </div>
                        <div>
                            <h1 className="text-xl font-bold text-slate-800 dark:text-white">
                                To-do Board
                            </h1>
                            <p className="text-sm text-slate-500">
                                {viewUser
                                    ? `Viewing tasks assigned to ${viewUser.fullName || viewUser.name}`
                                    : "Organize your work and track task progress."}
                            </p>
                        </div>
                    </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="inline-flex rounded-xl bg-slate-100 p-1 dark:bg-slate-800">
                        {[
                            { id: "grid", label: "Grid", icon: LayoutGrid },
                            { id: "row", label: "Single row", icon: Columns },
                        ].map(({ id, label, icon: TabIcon }) => (
                            <button
                                key={id}
                                type="button"
                                onClick={() => setViewMode(id)}
                                aria-pressed={viewMode === id}
                                className={`inline-flex cursor-pointer items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-medium transition ${viewMode === id
                                    ? "bg-white text-blue-600 shadow-sm dark:bg-slate-900 dark:text-blue-300"
                                    : "text-slate-500 hover:text-slate-700 dark:text-slate-400 dark:hover:text-slate-200"
                                    }`}
                            >
                                <TabIcon size={15} />
                            </button>
                        ))}
                    </div>

                    <button
                        type="button"
                        onClick={openCreateModal}
                        className="inline-flex items-center justify-center gap-2 rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-blue-700"
                    >
                        <Plus size={18} />
                        Add New Task
                    </button>
                </div>
            </div>

            {/* Filters */}
            <div className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-3 dark:border-slate-700 dark:bg-slate-900 sm:flex-row">
                {isAdmin && (
                    <TodoUserPicker
                        value={viewUser}
                        onChange={setViewUser}
                        currentUserId={currentUserId}
                        className="sm:w-64 sm:shrink-0"
                    />
                )}

                <input
                    type="search"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Search tasks..."
                    className="min-w-0 flex-1 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-blue-400 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                />

                <select
                    value={filterPriority}
                    onChange={(e) => setFilterPriority(e.target.value)}
                    className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                >
                    <option value="all">All priorities</option>
                    <option value="low">Low priority</option>
                    <option value="medium">Medium priority</option>
                    <option value="high">High priority</option>
                    <option value="urgent">Urgent</option>
                </select>

                <button
                    type="button"
                    onClick={loadTodos}
                    disabled={loading}
                    title="Refresh tasks"
                    className="flex items-center justify-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-600 hover:bg-slate-50 disabled:opacity-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                >
                    <RefreshCw size={16} className={loading ? "animate-spin" : ""} />
                    Refresh
                </button>
            </div>

            {/* Board */}
            {loading ? (
                <div className="flex flex-1 items-center justify-center rounded-xl border border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-900">
                    <Loader2 className="animate-spin text-blue-600" size={28} />
                </div>
            ) : (
                <div
                    className={`min-h-0 flex-1 gap-4 pb-2 ${isRow
                        ? "flex snap-x overflow-x-auto"
                        : "grid grid-cols-1 overflow-y-auto md:grid-cols-2 2xl:grid-cols-4 2xl:overflow-x-auto"
                        }`}
                >
                    {columns.map((column) => {
                        const Icon = column.icon;
                        const columnTodos = groupedTodos[column.id] || [];

                        return (
                            <section
                                key={column.id}
                                onDragOver={(e) => e.preventDefault()}
                                onDrop={() => handleDrop(column.id)}
                                className={`flex min-h-0 flex-col rounded-xl border border-slate-200 bg-slate-50/80 p-3 dark:border-slate-700 dark:bg-slate-950/40 2xl:h-full ${isRow
                                        ? "h-[70vh] min-h-[28rem] w-[85%] shrink-0 snap-start sm:w-72 xl:w-auto xl:min-w-64 xl:flex-1"
                                        : "h-[28rem]"
                                    }`}                            >
                                <div
                                    className={`mb-3 flex shrink-0 items-center justify-between rounded-lg px-3 py-2.5 ${column.header}`}
                                >
                                    <div className="flex items-center gap-2">
                                        <Icon size={17} />
                                        <h2 className="text-sm font-semibold">
                                            {column.title}
                                        </h2>
                                        <span className="rounded-full bg-white/70 px-2 py-0.5 text-xs font-semibold dark:bg-black/20">
                                            {columnTodos.length}
                                        </span>
                                    </div>
                                </div>

                                <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto pr-1">
                                    {columnTodos.map((todo) => (
                                        <article
                                            key={todo._id}
                                            draggable
                                            onDragStart={() => setDraggedTodo(todo)}
                                            onDragEnd={() => setDraggedTodo(null)}
                                            className="group shrink-0 cursor-grab rounded-xl border border-slate-200 bg-white p-3.5 shadow-sm transition hover:-translate-y-0.5 hover:border-blue-200 hover:shadow-md active:cursor-grabbing dark:border-slate-700 dark:bg-slate-900"
                                        >
                                            <div className="mb-2 flex items-start justify-between gap-2">
                                                <span
                                                    className={`rounded-md px-2 py-1 text-[10px] font-bold uppercase tracking-wide ${priorityStyles[todo.priority] ||
                                                        priorityStyles.medium
                                                        }`}
                                                >
                                                    {todo.priority || "medium"}
                                                </span>

                                                <div className="flex items-center gap-0.5">
                                                    {canEdit(todo) && (
                                                        <button
                                                            type="button"
                                                            onClick={() => openEditModal(todo)}
                                                            title="Edit task"
                                                            className="rounded-lg p-1.5 text-slate-400 opacity-100 transition hover:bg-slate-100 hover:text-blue-600 dark:hover:bg-slate-800 sm:opacity-0 sm:group-hover:opacity-100 cursor-pointer"
                                                        >
                                                            <Pencil size={15} />
                                                        </button>
                                                    )}

                                                    {canDelete(todo) && (
                                                        <button
                                                            type="button"
                                                            onClick={() => setDeleteTarget(todo)}
                                                            title="Delete task"
                                                            className="rounded-lg p-1.5 text-slate-400 opacity-100 transition hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-950/40 sm:opacity-0 sm:group-hover:opacity-100 cursor-pointer"
                                                        >
                                                            <Trash2 size={15} />
                                                        </button>
                                                    )}
                                                </div>
                                            </div>

                                            <h3 className="break-words text-sm font-semibold text-slate-800 dark:text-slate-100">
                                                {todo.title}
                                            </h3>

                                            {todo.description && (
                                                <div className="">
                                                    <p
                                                        className={`whitespace-pre-wrap break-words text-xs leading-5 text-slate-500 dark:text-slate-400 ${expandedTodos[todo._id] ? "" : "line-clamp-2"
                                                            }`}
                                                    >
                                                        {todo.description}
                                                    </p>

                                                    {todo.description.length > 120 && (
                                                        <button
                                                            type="button"
                                                            onClick={() => toggleExpanded(todo._id)}
                                                            className="mt-1 cursor-pointer text-xs font-semibold text-blue-600 hover:text-blue-700 dark:text-blue-400 dark:hover:text-blue-300"
                                                        >
                                                            {expandedTodos[todo._id] ? "Show less" : "Read more"}
                                                        </button>
                                                    )}
                                                </div>
                                            )}

                                            <div className="mt-1 space-y-1.5 border-t border-slate-100 pt-3 text-xs dark:border-slate-800">
                                                {/* Created date */}
                                                <div className="flex items-center justify-between gap-2 text-slate-500">
                                                    <span className="flex items-center gap-1.5">
                                                        <CalendarDays size={13} />
                                                        Created
                                                    </span>
                                                    <span className="font-medium text-slate-600 dark:text-slate-300">
                                                        {todo.createdAt ? formatDate(todo.createdAt) : "—"}
                                                    </span>
                                                </div>

                                                {/* Due date */}
                                                <div className="flex items-center justify-between gap-2 text-slate-500">
                                                    <span className="flex items-center gap-1.5">
                                                        <Clock3 size={13} />
                                                        Due
                                                    </span>
                                                    <span
                                                        className={
                                                            isOverdue(todo.dueDate, todo.status)
                                                                ? "font-semibold text-red-600"
                                                                : "font-medium text-slate-600 dark:text-slate-300"
                                                        }
                                                    >
                                                        {todo.dueDate ? formatDate(todo.dueDate) : "No due date"}
                                                        {isOverdue(todo.dueDate, todo.status) && " · Overdue"}
                                                    </span>
                                                </div>

                                                {/* Created by: only when creator and assignee are different people */}
                                                {!isSamePerson(todo.createdBy, todo.assignedTo) &&
                                                    getPersonName(todo.createdBy) && (
                                                        <p
                                                            className="truncate pt-0.5 text-[11px] text-slate-400"
                                                            title={getPersonName(todo.createdBy)}
                                                        >
                                                            Created by{" "}
                                                            <span className="font-medium text-slate-600 dark:text-slate-300">
                                                                {String(getId(todo.createdBy)) === String(currentUserId)
                                                                    ? "you"
                                                                    : getPersonName(todo.createdBy)}
                                                            </span>
                                                        </p>
                                                    )}
                                            </div>

                                            <div className="mt-3">
                                                <select
                                                    aria-label={`Change status for ${todo.title}`}
                                                    value={todo.status}
                                                    onChange={(e) =>
                                                        handleStatusChange(todo, e.target.value)
                                                    }
                                                    className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs text-slate-600 outline-none focus:border-blue-400 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300"
                                                >
                                                    {columns.map((item) => (
                                                        <option key={item.id} value={item.id}>
                                                            Move to {item.title}
                                                        </option>
                                                    ))}
                                                </select>
                                            </div>
                                        </article>
                                    ))}

                                    {columnTodos.length === 0 && (
                                        <div className="flex min-h-32 flex-1 flex-col items-center justify-center rounded-xl border border-dashed border-slate-200 bg-white/60 px-3 text-center dark:border-slate-700 dark:bg-slate-900/40">
                                            <Icon size={22} className="mb-2 text-slate-300" />
                                            <p className="text-xs font-medium text-slate-400">
                                                No {column.title.toLowerCase()} tasks
                                            </p>
                                            <p className="mt-1 text-[11px] text-slate-400">
                                                Drag a task here to update its status.
                                            </p>
                                        </div>
                                    )}
                                </div>
                            </section>
                        );
                    })}
                </div>
            )}

            <TodoModal
                isOpen={modalOpen}
                onClose={closeModal}
                onSubmit={handleSaveTodo}
                todo={selectedTodo}
                user={user}
                assignSame={shouldAssignSame}
                loading={saving}
            />

            <ConfirmDeleteModal
                open={!!deleteTarget}
                title="Delete Task"
                message={`Are you sure you want to delete "${deleteTarget?.title}"${deleteTarget && !isSamePerson(deleteTarget.createdBy, deleteTarget.assignedTo)
                    ? ` assigned to ${getPersonName(deleteTarget.assignedTo) || "this employee"}`
                    : ""
                    }? This cannot be undone.`}
                confirmText="Delete"
                confirmVariant="danger"
                onClose={() => setDeleteTarget(null)}
                onConfirm={handleDeleteTodo}
            />
        </div>
    );
};

export default TodoBoard;
