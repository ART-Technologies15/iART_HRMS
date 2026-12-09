import React, { useCallback, useEffect, useRef, useState } from "react";
import { Check, ChevronDown, Loader2, Search, UserRound } from "lucide-react";
import { toast } from "react-toastify";
import { getPhoneBook } from "../api/authApi";

const nameOf = (u) => u?.fullName || u?.name || "Unknown";

/**
 * Searchable employee picker for the admin To-do board.
 *
 *  - value:         selected employee object, or null for "My tasks"
 *  - onChange:      called with the employee object, or null for "My tasks"
 *  - currentUserId: the logged-in admin (hidden from the list; "My tasks" covers it)
 *
 * The employee list is NOT fetched until the field is clicked.
 * Typing in the search box re-queries the server (debounced).
 */
const TodoUserPicker = ({ value, onChange, currentUserId, className = "" }) => {
    const [open, setOpen] = useState(false);
    const [query, setQuery] = useState("");
    const [users, setUsers] = useState([]);
    const [loading, setLoading] = useState(false);

    const wrapperRef = useRef(null);
    const requestRef = useRef(0); // ignore out-of-order responses
    const loadedRef = useRef(false);
    const lastTermRef = useRef("");

    const fetchUsers = useCallback(async (term) => {
        const requestId = ++requestRef.current;
        lastTermRef.current = term;

        try {
            setLoading(true);

            const response = await getPhoneBook({
                page: 1,
                limit: 100,
                search: term,
            });

            if (requestId !== requestRef.current) return;

            if (response?.success) {
                setUsers(response.users || []);
            } else {
                setUsers([]);
                toast.error(response?.message || "Unable to load employees.");
            }
        } catch {
            if (requestId !== requestRef.current) return;
            setUsers([]);
            toast.error("Unable to load employees.");
        } finally {
            if (requestId === requestRef.current) setLoading(false);
        }
    }, []);

    // Open/close. The API is only called from here (first click) and from the search box.
    const handleToggle = () => {
        if (open) {
            setOpen(false);
            return;
        }

        setOpen(true);
        setQuery("");

        // First open, or the list is still filtered from an earlier search
        if (!loadedRef.current || lastTermRef.current !== "") {
            loadedRef.current = true;
            fetchUsers("");
        }
    };

    // Debounced server-side search
    useEffect(() => {
        if (!open || !loadedRef.current) return;

        const term = query.trim();
        if (term === lastTermRef.current) return;

        const timer = setTimeout(() => fetchUsers(term), 300);
        return () => clearTimeout(timer);
    }, [query, open, fetchUsers]);

    // Close on outside click / Escape
    useEffect(() => {
        if (!open) return;

        const onMouseDown = (e) => {
            if (wrapperRef.current && !wrapperRef.current.contains(e.target)) {
                setOpen(false);
            }
        };
        const onKeyDown = (e) => {
            if (e.key === "Escape") setOpen(false);
        };

        document.addEventListener("mousedown", onMouseDown);
        document.addEventListener("keydown", onKeyDown);
        return () => {
            document.removeEventListener("mousedown", onMouseDown);
            document.removeEventListener("keydown", onKeyDown);
        };
    }, [open]);

    const select = (employee) => {
        onChange(employee);
        setOpen(false);
    };

    const visibleUsers = users.filter(
        (u) => String(u._id) !== String(currentUserId)
    );

    return (
        <div ref={wrapperRef} className={`relative ${className}`}>
            <button
                type="button"
                onClick={handleToggle}
                aria-haspopup="listbox"
                aria-expanded={open}
                className="flex w-full items-center justify-between gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-left text-sm text-slate-700 outline-none transition hover:border-slate-300 focus:border-blue-400 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            >
                <span className="flex min-w-0 items-center gap-2">
                    <UserRound size={15} className="shrink-0 text-slate-400" />
                    <span className="truncate">
                        {value ? nameOf(value) : "My tasks"}
                    </span>
                </span>
                <ChevronDown
                    size={15}
                    className={`shrink-0 text-slate-400 transition-transform ${open ? "rotate-180" : ""
                        }`}
                />
            </button>

            {open && (
                <div className="absolute left-0 right-0 z-50 mt-1.5 min-w-[18rem] overflow-hidden rounded-xl border border-slate-200 bg-white shadow-lg dark:border-slate-700 dark:bg-slate-900">
                    {/* Search */}
                    <div className="relative border-b border-slate-100 p-2 dark:border-slate-800">
                        <Search
                            size={15}
                            className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-slate-400"
                        />
                        <input
                            type="text"
                            autoFocus
                            value={query}
                            onChange={(e) => setQuery(e.target.value)}
                            placeholder="Search employee..."
                            className="w-full rounded-lg border border-slate-200 bg-white py-1.5 pl-8 pr-3 text-sm outline-none focus:border-blue-400 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                        />
                    </div>

                    <ul
                        role="listbox"
                        className="max-h-64 overflow-y-auto p-1"
                    >
                        {/* My tasks (default) */}
                        {!query.trim() && (
                            <li>
                                <button
                                    type="button"
                                    onClick={() => select(null)}
                                    className="flex w-full items-center justify-between gap-2 rounded-lg px-3 py-2 text-left text-sm hover:bg-slate-50 dark:hover:bg-slate-800"
                                >
                                    <span className="font-medium text-slate-800 dark:text-slate-100">
                                        My tasks
                                    </span>
                                    {!value && (
                                        <Check size={15} className="text-blue-600" />
                                    )}
                                </button>
                            </li>
                        )}

                        {loading && (
                            <li className="flex items-center justify-center gap-2 px-3 py-4 text-xs text-slate-400">
                                <Loader2 size={14} className="animate-spin" />
                                Loading employees...
                            </li>
                        )}

                        {!loading && visibleUsers.length === 0 && (
                            <li className="px-3 py-4 text-center text-xs text-slate-400">
                                No employees found
                            </li>
                        )}

                        {!loading &&
                            visibleUsers.map((employee) => {
                                const selected =
                                    value && String(value._id) === String(employee._id);

                                return (
                                    <li key={employee._id}>
                                        <button
                                            type="button"
                                            onClick={() => select(employee)}
                                            className={`flex w-full items-center justify-between gap-2 rounded-lg px-3 py-2 text-left hover:bg-slate-50 dark:hover:bg-slate-800 ${selected ? "bg-blue-50/60 dark:bg-slate-800" : ""
                                                }`}
                                        >
                                            <span className="min-w-0">
                                                <span className="block truncate text-sm font-medium text-slate-800 dark:text-slate-100">
                                                    {nameOf(employee)}
                                                </span>
                                                {(employee.designation || employee.employeeId) && (
                                                    <span className="block truncate text-[11px] text-slate-400">
                                                        {[employee.employeeId, employee.designation]
                                                            .filter(Boolean)
                                                            .join(" · ")}
                                                    </span>
                                                )}
                                            </span>
                                            {selected && (
                                                <Check size={15} className="shrink-0 text-blue-600" />
                                            )}
                                        </button>
                                    </li>
                                );
                            })}
                    </ul>
                </div>
            )}
        </div>
    );
};

export default TodoUserPicker;