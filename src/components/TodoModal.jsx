import React, { useEffect, useState } from "react";
import { X, Loader2, UserRound, CalendarDays } from "lucide-react";
import { toast } from "react-toastify";
import { getPhoneBook } from "../api/authApi";

const getTodayDate = () => {
    const today = new Date();

    const year = today.getFullYear();
    const month = String(today.getMonth() + 1).padStart(2, "0");
    const day = String(today.getDate()).padStart(2, "0");

    return `${year}-${month}-${day}`;
};

const initialForm = {
    title: "",
    description: "",
    priority: "medium",
    status: "pending",
    dueDate: "",
    assignedTo: "",
};

const TodoModal = ({
    isOpen,
    onClose,
    onSubmit,
    todo = null,
    user,
    assignSame = false,
    loading = false,
}) => {
    const [form, setForm] = useState(initialForm);
    const [users, setUsers] = useState([]);
    const [usersLoading, setUsersLoading] = useState(false);
    const [usersLoaded, setUsersLoaded] = useState(false);

    const userId = user?._id || user?.id;
    const isAdmin = user?.role === "admin";
    const showAssigneeDropdown = isAdmin && !assignSame;

    useEffect(() => {
        if (!isOpen) return;

        setForm({
            title: todo?.title || "",
            description: todo?.description || "",
            priority: todo?.priority || "medium",
            status: todo?.status || "pending",
            dueDate: todo?.dueDate
                ? new Date(todo.dueDate).toISOString().slice(0, 10)
                : getTodayDate(),
            assignedTo:
                typeof todo?.assignedTo === "object"
                    ? todo.assignedTo?._id || ""
                    : todo?.assignedTo || userId || "",
        });
    }, [isOpen, todo, userId]);

    const loadUsers = async () => {
        if (!showAssigneeDropdown || usersLoaded || usersLoading) return;

        try {
            setUsersLoading(true);

            const response = await getPhoneBook({
                page: 1,
                limit: 100,
                search: "",
            });

            if (response?.success) {
                setUsers(response.users || []);
                setUsersLoaded(true);
            } else {
                toast.error(response?.message || "Unable to load employees.");
            }
        } catch {
            toast.error("Unable to load employees.");
        } finally {
            setUsersLoading(false);
        }
    };

    const handleChange = (e) => {
        const { name, value } = e.target;
        setForm((prev) => ({ ...prev, [name]: value }));
    };

    const handleSubmit = (e) => {
        e.preventDefault();

        if (!form.title.trim()) {
            toast.error("Please enter a task title.");
            return;
        }

        const payload = {
            title: form.title.trim(),
            description: form.description.trim(),
            priority: form.priority,
            status: form.status,
            dueDate: form.dueDate || getTodayDate(),
            assignedTo: showAssigneeDropdown
                ? form.assignedTo || userId
                : userId,
        };

        if (!payload.assignedTo) {
            toast.error("Unable to identify the assigned user.");
            return;
        }

        onSubmit(payload);
    };

    if (!isOpen) return null;

    return (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/40 p-3 backdrop-blur-[2px]">
            <div className="w-full max-w-xl overflow-hidden rounded-2xl bg-white shadow-2xl dark:bg-slate-900">
                <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4 dark:border-slate-700">
                    <div>
                        <h2 className="text-lg font-semibold text-slate-800 dark:text-white">
                            {todo ? "Update Task" : "Create New Task"}
                        </h2>
                        <p className="mt-0.5 text-xs text-slate-500">
                            Add task details and manage its assignment.
                        </p>
                    </div>

                    <button
                        type="button"
                        onClick={onClose}
                        className="rounded-lg p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800"
                    >
                        <X size={20} />
                    </button>
                </div>

                <form onSubmit={handleSubmit} className="space-y-4 p-5">
                    <div>
                        <label className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-200">
                            Task Title <span className="text-red-500">*</span>
                        </label>
                        <input
                            name="title"
                            value={form.title}
                            onChange={handleChange}
                            maxLength={200}
                            required
                            placeholder="e.g. Complete employee dashboard"
                            className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm outline-none transition focus:border-blue-400 focus:ring-2 focus:ring-blue-100 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                        />
                    </div>

                    <div>
                        <label className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-200">
                            Description
                        </label>
                        <textarea
                            name="description"
                            value={form.description}
                            onChange={handleChange}
                            rows={4}
                            maxLength={2000}
                            placeholder="Add task details..."
                            className="w-full resize-none rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm outline-none focus:border-blue-400 focus:ring-2 focus:ring-blue-100 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                        />
                    </div>

                    {showAssigneeDropdown && (
                        <div>
                            <label className="mb-1.5 flex items-center gap-2 text-sm font-medium text-slate-700 dark:text-slate-200">
                                <UserRound size={15} />
                                Assign To
                            </label>

                            <select
                                name="assignedTo"
                                value={form.assignedTo}
                                onFocus={loadUsers}
                                onClick={loadUsers}
                                onChange={handleChange}
                                className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm outline-none focus:border-blue-400 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                            >
                                <option value="">
                                    {usersLoading ? "Loading employees..." : "Select employee"}
                                </option>

                                {users.map((employee) => (
                                    <option key={employee._id} value={employee._id}>
                                        {employee.fullName || employee.name || "Unknown"}
                                        {employee.designation ? ` - ${employee.designation}` : ""}
                                    </option>
                                ))}
                            </select>
                        </div>
                    )}

                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                        <div>
                            <label className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-200">
                                Priority
                            </label>
                            <select
                                name="priority"
                                value={form.priority}
                                onChange={handleChange}
                                className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                            >
                                <option value="low">Low</option>
                                <option value="medium">Medium</option>
                                <option value="high">High</option>
                                <option value="urgent">Urgent</option>
                            </select>
                        </div>

                        <div>
                            <label className="mb-1.5 flex items-center gap-2 text-sm font-medium text-slate-700 dark:text-slate-200">
                                <CalendarDays size={15} />
                                Due Date
                            </label>
                            <input
                                type="date"
                                name="dueDate"
                                value={form.dueDate}
                                onChange={handleChange}
                                className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                            />
                        </div>
                    </div>

                    {todo && (
                        <div>
                            <label className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-200">
                                Status
                            </label>
                            <select
                                name="status"
                                value={form.status}
                                onChange={handleChange}
                                className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                            >
                                <option value="pending">Pending</option>
                                <option value="in_progress">In Progress</option>
                                <option value="completed">Completed</option>
                                <option value="cancelled">Cancelled</option>
                            </select>
                        </div>
                    )}

                    <div className="flex justify-end gap-2 border-t border-slate-100 pt-4 dark:border-slate-700">
                        <button
                            type="button"
                            onClick={onClose}
                            className="rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-medium text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                        >
                            Cancel
                        </button>

                        <button
                            type="submit"
                            disabled={loading}
                            className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-5 py-2.5 text-sm font-medium text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-60"
                        >
                            {loading && <Loader2 size={16} className="animate-spin" />}
                            {todo ? "Save Changes" : "Create Task"}
                        </button>
                    </div>
                </form>
            </div>
        </div>
    );
};

export default TodoModal;
