
import mongoose from "mongoose";
import Todo from "../models/Todo.js";
import User from "../models/Users.js";

// ======================================================
// REUSABLE HELPERS
// ======================================================

// Standard API response
const sendResponse = (
    res,
    data = null,
    message = "Success",
    statusCode = 200
) => {
    return res.status(statusCode).json({
        success: true,
        message,
        data,
    });
};

// Reusable error creator
const createError = (
    message,
    statusCode = 400,
    code = "BAD_REQUEST"
) => {
    const error = new Error(message);
    error.statusCode = statusCode;
    error.code = code;
    return error;
};

// Reusable controller wrapper

// ======================================================
// REUSABLE CONTROLLER ERROR HANDLER
// ======================================================
const handleController = (controller) => {
    return async (req, res) => {
        try {
            await controller(req, res);
        } catch (error) {
            if (res.headersSent) return;

            let statusCode = error.statusCode || 500;
            let message = error.message || "Internal server error";
            let code = error.code || "INTERNAL_SERVER_ERROR";

            // Mongoose validation errors
            if (error.name === "ValidationError") {
                statusCode = 400;
                message = error.message;
                code = "VALIDATION_ERROR";
            }

            // Invalid MongoDB ObjectId
            if (error.name === "CastError") {
                statusCode = 400;
                message = "Invalid ID provided";
                code = "INVALID_ID";
            }

            // Duplicate key errors
            if (error.code === 11000) {
                statusCode = 409;
                message = "A record with this value already exists";
                code = "DUPLICATE_RECORD";
            }

            // Log unexpected server errors only
            if (statusCode >= 500) {
                console.error("[TODO_CONTROLLER_ERROR]", {
                    method: req.method,
                    url: req.originalUrl,
                    userId:
                        req.user?._id?.toString() ||
                        req.user?.id?.toString() ||
                        null,
                    message: error.message,
                    name: error.name,
                    code: error.code,
                    stack: error.stack,
                    timestamp: new Date().toISOString(),
                });
            }

            return res.status(statusCode).json({
                success: false,
                message:
                    statusCode >= 500
                        ? "Internal server error"
                        : message,
                code,
            });
        }
    };
};

// Get authenticated user
const getCurrentUser = (req) => {
    return req.user || req.auth || null;
};

// Get authenticated user ID
const getUserId = (req) => {
    const user = getCurrentUser(req);

    return (
        user?._id?.toString() ||
        user?.id?.toString() ||
        user?.userId?.toString() ||
        null
    );
};

// Check manager roles
const isManager = (req) => {
    const user = getCurrentUser(req);

    return ["admin", "hr"].includes(user?.role);
};

// Check admin role only
const isAdmin = (req) => {
    return getCurrentUser(req)?.role === "admin";
};

// Validate MongoDB ObjectId
const validateObjectId = (id, field = "ID") => {
    if (!id || !mongoose.Types.ObjectId.isValid(id)) {
        throw createError(
            `Invalid ${field}`,
            400,
            "INVALID_ID"
        );
    }
};

// Validate task visibility
const ensureCanView = (todo, req) => {
    if (isManager(req)) return;

    const userId = getUserId(req);

    const isAssignee =
        todo.assignedTo?.toString() === userId;

    const isCreator =
        todo.createdBy?.toString() === userId;

    if (!isAssignee && !isCreator) {
        throw createError(
            "You are not authorized to access this task",
            403,
            "TODO_ACCESS_DENIED"
        );
    }
};

// Admin can delete any task.
// Everyone else can only delete a task they created for themselves.
const canDeleteTodo = (todo, req) => {
    if (isAdmin(req)) return true;

    const userId = getUserId(req);
    if (!userId) return false;

    return (
        todo.createdBy?.toString() === userId &&
        todo.assignedTo?.toString() === userId
    );
};

// Find task or throw error
const getTodoOrFail = async (id) => {
    validateObjectId(id, "Todo ID");

    const todo = await Todo.findById(id);

    if (!todo) {
        throw createError(
            "Todo not found",
            404,
            "TODO_NOT_FOUND"
        );
    }

    return todo;
};

// Validate task status
const validateStatus = (status) => {
    const allowedStatuses = [
        "pending",
        "in_progress",
        "completed",
        "cancelled",
    ];

    if (!allowedStatuses.includes(status)) {
        throw createError(
            "Invalid task status",
            400,
            "INVALID_STATUS"
        );
    }
};

// Validate priority
const validatePriority = (priority) => {
    const allowedPriorities = [
        "low",
        "medium",
        "high",
        "urgent",
    ];

    if (!allowedPriorities.includes(priority)) {
        throw createError(
            "Invalid task priority",
            400,
            "INVALID_PRIORITY"
        );
    }
};

// Validate date
const validateDate = (date, field = "date") => {
    if (!date) return null;

    const parsedDate = new Date(date);

    if (Number.isNaN(parsedDate.getTime())) {
        throw createError(
            `Invalid ${field}`,
            400,
            "INVALID_DATE"
        );
    }

    return parsedDate;
};

// Escape regular expression input
const escapeRegex = (value) => {
    return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
};

// Populate common Todo fields
const populateTodo = (query) => {
    return query
        .populate("createdBy", "name employeeId profilePhoto")
        .populate("assignedTo", "name employeeId profilePhoto")
        .populate("updatedBy", "name employeeId");
};

// Update completion timestamp
const updateCompletionStatus = (todo) => {
    if (todo.status === "completed") {
        todo.completedAt = todo.completedAt || new Date();
    } else {
        todo.completedAt = null;
    }
};

// ======================================================
// 1. CREATE TODO
// POST /api/v1/todos
// ======================================================

const createTodoHandler = async (req, res) => {
    const userId = getUserId(req);

    if (!userId) {
        throw createError(
            "Authentication required",
            401,
            "UNAUTHENTICATED"
        );
    }

    const {
        title,
        description,
        priority,
        dueDate,
        checklist,
        assignedTo,
    } = req.body;

    if (typeof title !== "string" || !title.trim()) {
        throw createError(
            "Task title is required",
            400,
            "TODO_TITLE_REQUIRED"
        );
    }

    if (title.trim().length > 200) {
        throw createError(
            "Task title cannot exceed 200 characters",
            400,
            "TODO_TITLE_TOO_LONG"
        );
    }

    if (
        description !== undefined &&
        (typeof description !== "string" ||
            description.length > 2000)
    ) {
        throw createError(
            "Description cannot exceed 2000 characters",
            400,
            "INVALID_DESCRIPTION"
        );
    }

    const taskPriority = priority || "medium";
    validatePriority(taskPriority);

    const parsedDueDate = validateDate(dueDate, "due date");

    if (checklist !== undefined && !Array.isArray(checklist)) {
        throw createError(
            "Checklist must be an array",
            400,
            "INVALID_CHECKLIST"
        );
    }

    // Employees create tasks for themselves.
    // Admin/HR can assign tasks to other employees.
    let assigneeId = userId;

    if (isManager(req) && assignedTo) {
        validateObjectId(assignedTo, "Assigned employee ID");
        assigneeId = assignedTo;
    }

    const employee = await User.findOne({
        _id: assigneeId,
        isActive: true,
    }).select("_id");

    if (!employee) {
        throw createError(
            "Assigned employee not found or inactive",
            404,
            "ASSIGNEE_NOT_FOUND"
        );
    }

    const todo = await Todo.create({
        title: title.trim(),
        description: description?.trim() || "",
        priority: taskPriority,
        dueDate: parsedDueDate,
        checklist: checklist || [],
        createdBy: userId,
        assignedTo: assigneeId,
        updatedBy: userId,
    });

    const populatedTodo = await populateTodo(
        Todo.findById(todo._id)
    );

    return sendResponse(
        res,
        populatedTodo,
        "Todo created successfully",
        201
    );
};

// ======================================================
// 2. GET TODOS
// GET /api/v1/todos
// ======================================================

// Shared by "my todos" and "admin views a user's todos"
const listTodosForAssignee = async (req, res, assigneeId, extraData = {}) => {
    const {
        page = 1,
        limit = 10,
        search,
        status,
        priority,
        from,
        to,
        sortBy = "dueDate",
        sortOrder = "asc",
    } = req.query;

    const currentPage = Math.max(1, parseInt(page, 10) || 1);
    const perPage = Math.min(
        100,
        Math.max(1, parseInt(limit, 10) || 10)
    );

    const filter = { assignedTo: assigneeId };

    // Status filter
    if (status) {
        validateStatus(status);
        filter.status = status;
    }

    // Priority filter
    if (priority) {
        validatePriority(priority);
        filter.priority = priority;
    }

    // Search filter
    if (search?.trim()) {
        const searchRegex = new RegExp(escapeRegex(search.trim()), "i");

        filter.$or = [
            { title: searchRegex },
            { description: searchRegex },
        ];
    }

    // Due date range filter
    if (from || to) {
        const dateFilter = {};

        if (from) {
            dateFilter.$gte = validateDate(from, "from date");
        }

        if (to) {
            dateFilter.$lte = validateDate(to, "to date");
        }

        if (
            dateFilter.$gte &&
            dateFilter.$lte &&
            dateFilter.$gte > dateFilter.$lte
        ) {
            throw createError(
                "From date must be before or equal to To date",
                400,
                "INVALID_DATE_RANGE"
            );
        }

        filter.dueDate = dateFilter;
    }

    // Sorting
    const allowedSortFields = [
        "dueDate",
        "createdAt",
        "updatedAt",
        "priority",
        "status",
        "title",
    ];

    if (!allowedSortFields.includes(sortBy)) {
        throw createError(
            "Invalid sorting field",
            400,
            "INVALID_SORT_FIELD"
        );
    }

    const sort = {
        [sortBy]: sortOrder === "desc" ? -1 : 1,
    };

    const [todos, total] = await Promise.all([
        populateTodo(
            Todo.find(filter)
                .sort(sort)
                .skip((currentPage - 1) * perPage)
                .limit(perPage)
        ).lean(),

        Todo.countDocuments(filter),
    ]);

    return sendResponse(
        res,
        {
            ...extraData,
            todos,
            pagination: {
                page: currentPage,
                limit: perPage,
                total,
                totalPages: Math.ceil(total / perPage),
                hasNextPage: currentPage * perPage < total,
                hasPreviousPage: currentPage > 1,
            },
        },
        "Todos fetched successfully"
    );
};

const getTodosHandler = async (req, res) => {
    const userId = getUserId(req);

    if (!userId) {
        throw createError(
            "Authentication required",
            401,
            "UNAUTHENTICATED"
        );
    }

    return listTodosForAssignee(req, res, userId);
};

// ======================================================
// 2B. ADMIN: GET A USER'S TODOS
// GET /api/v1/todos/user/:userId
// ======================================================

const getUserTodosForAdminHandler = async (req, res) => {
    if (!isAdmin(req)) {
        throw createError(
            "Only Admin can view another user's tasks",
            403,
            "ADMIN_ONLY"
        );
    }

    const { userId } = req.params;

    validateObjectId(userId, "User ID");

    const employee = await User.findById(userId)
        .select("name employeeId designation department profilePhoto isActive")
        .lean();

    if (!employee) {
        throw createError(
            "User not found",
            404,
            "USER_NOT_FOUND"
        );
    }

    return listTodosForAssignee(req, res, userId, { employee });
};

// ======================================================
// 3. GET TODO BY ID
// GET /api/v1/todos/:id
// ======================================================

const getTodoByIdHandler = async (req, res) => {
    const todo = await getTodoOrFail(req.params.id);

    ensureCanView(todo, req);

    const populatedTodo = await populateTodo(
        Todo.findById(todo._id)
    );

    return sendResponse(
        res,
        populatedTodo,
        "Todo fetched successfully"
    );
};

// ======================================================
// 4. UPDATE TODO
// PATCH /api/v1/todos/:id
// ======================================================

const updateTodoHandler = async (req, res) => {
    const userId = getUserId(req);

    const todo = await getTodoOrFail(req.params.id);

    ensureCanView(todo, req);

    const isCreator =
        todo.createdBy.toString() === userId;

    const canEditDetails = isManager(req) || isCreator;

    const {
        title,
        description,
        priority,
        dueDate,
        assignedTo,
        checklist,
        completionNote,
        status,
    } = req.body;

    // Only creator/Admin/HR can edit task details.
    if (!canEditDetails) {
        const attemptedDetailUpdate =
            title !== undefined ||
            description !== undefined ||
            priority !== undefined ||
            dueDate !== undefined ||
            assignedTo !== undefined ||
            checklist !== undefined;

        if (attemptedDetailUpdate) {
            throw createError(
                "You are not authorized to edit task details",
                403,
                "TODO_EDIT_DENIED"
            );
        }
    }

    if (title !== undefined) {
        if (typeof title !== "string" || !title.trim()) {
            throw createError(
                "Task title cannot be empty",
                400,
                "TODO_TITLE_REQUIRED"
            );
        }

        if (title.trim().length > 200) {
            throw createError(
                "Task title cannot exceed 200 characters",
                400,
                "TODO_TITLE_TOO_LONG"
            );
        }

        todo.title = title.trim();
    }

    if (description !== undefined) {
        if (
            typeof description !== "string" ||
            description.length > 2000
        ) {
            throw createError(
                "Description cannot exceed 2000 characters",
                400,
                "INVALID_DESCRIPTION"
            );
        }

        todo.description = description.trim();
    }

    if (priority !== undefined) {
        validatePriority(priority);
        todo.priority = priority;
    }

    if (dueDate !== undefined) {
        todo.dueDate = validateDate(dueDate, "due date");
    }

    if (assignedTo !== undefined) {
        const currentAssignedTo = todo.assignedTo?._id
            ? todo.assignedTo._id.toString()
            : todo.assignedTo.toString();

        const newAssignedTo = assignedTo.toString();

        // Only enforce reassignment permissions when the assignee changes
        if (currentAssignedTo !== newAssignedTo) {
            if (!isManager(req)) {
                throw createError(
                    403,
                    "Only Admin or HR can reassign tasks",
                    "TASK_REASSIGN_DENIED"
                );
            }

            const activeUser = await User.findOne({
                _id: newAssignedTo,
                isActive: true,
            }).select("_id");

            if (!activeUser) {
                throw createError(
                    404,
                    "Assigned user not found or inactive",
                    "ASSIGNEE_NOT_FOUND"
                );
            }

            todo.assignedTo = newAssignedTo;
        }
    }

    if (checklist !== undefined) {
        if (!Array.isArray(checklist)) {
            throw createError(
                "Checklist must be an array",
                400,
                "INVALID_CHECKLIST"
            );
        }

        todo.checklist = checklist;
    }

    if (completionNote !== undefined) {
        if (
            typeof completionNote !== "string" ||
            completionNote.length > 1000
        ) {
            throw createError(
                "Completion note cannot exceed 1000 characters",
                400,
                "INVALID_COMPLETION_NOTE"
            );
        }

        todo.completionNote = completionNote.trim();
    }

    if (status !== undefined) {
        validateStatus(status);
        todo.status = status;
        updateCompletionStatus(todo);
    }

    todo.updatedBy = userId;

    await todo.save();

    const populatedTodo = await populateTodo(
        Todo.findById(todo._id)
    );

    return sendResponse(
        res,
        populatedTodo,
        "Todo updated successfully"
    );
};

// ======================================================
// 5. UPDATE TODO STATUS
// PATCH /api/v1/todos/:id/status
// ======================================================

const updateTodoStatusHandler = async (req, res) => {
    const userId = getUserId(req);
    const { status, completionNote } = req.body;

    validateStatus(status);

    const todo = await getTodoOrFail(req.params.id);

    ensureCanView(todo, req);

    // Only the assigned employee, creator, Admin or HR
    // can update status through ensureCanView.
    todo.status = status;

    if (completionNote !== undefined) {
        if (
            typeof completionNote !== "string" ||
            completionNote.length > 1000
        ) {
            throw createError(
                "Completion note cannot exceed 1000 characters",
                400,
                "INVALID_COMPLETION_NOTE"
            );
        }

        todo.completionNote = completionNote.trim();
    }

    updateCompletionStatus(todo);

    todo.updatedBy = userId;

    await todo.save();

    return sendResponse(
        res,
        todo,
        "Todo status updated successfully"
    );
};

// ======================================================
// 6. UPDATE CHECKLIST ITEM
// PATCH /api/v1/todos/:id/checklist/:itemId
// ======================================================

const updateChecklistItemHandler = async (req, res) => {
    const userId = getUserId(req);
    const { isCompleted } = req.body;

    if (typeof isCompleted !== "boolean") {
        throw createError(
            "isCompleted must be a boolean",
            400,
            "INVALID_CHECKLIST_STATUS"
        );
    }

    const todo = await getTodoOrFail(req.params.id);

    ensureCanView(todo, req);

    const checklistItem = todo.checklist.id(
        req.params.itemId
    );

    if (!checklistItem) {
        throw createError(
            "Checklist item not found",
            404,
            "CHECKLIST_ITEM_NOT_FOUND"
        );
    }

    checklistItem.isCompleted = isCompleted;
    checklistItem.completedAt = isCompleted
        ? new Date()
        : null;

    todo.updatedBy = userId;

    await todo.save();

    return sendResponse(
        res,
        todo,
        "Checklist item updated successfully"
    );
};

// ======================================================
// 7. TODO STATISTICS
// GET /api/v1/todos/stats
// ======================================================

const getTodoStatsHandler = async (req, res) => {
    const filter = isManager(req)
        ? {}
        : { assignedTo: getUserId(req) };

    const now = new Date();

    const [
        total,
        pending,
        inProgress,
        completed,
        cancelled,
        overdue,
    ] = await Promise.all([
        Todo.countDocuments(filter),

        Todo.countDocuments({
            ...filter,
            status: "pending",
        }),

        Todo.countDocuments({
            ...filter,
            status: "in_progress",
        }),

        Todo.countDocuments({
            ...filter,
            status: "completed",
        }),

        Todo.countDocuments({
            ...filter,
            status: "cancelled",
        }),

        Todo.countDocuments({
            ...filter,
            status: {
                $in: ["pending", "in_progress"],
            },
            dueDate: {
                $lt: now,
            },
        }),
    ]);

    return sendResponse(
        res,
        {
            total,
            pending,
            inProgress,
            completed,
            cancelled,
            overdue,
        },
        "Todo statistics fetched successfully"
    );
};

// ======================================================
// 8. DELETE TODO
// DELETE /api/v1/todos/:id
// ======================================================

const deleteTodoHandler = async (req, res) => {
    const todo = await getTodoOrFail(req.params.id);

    if (!canDeleteTodo(todo, req)) {
        throw createError(
            "You can only delete tasks you created for yourself. Tasks assigned by someone else can only be deleted by an admin.",
            403,
            "TODO_DELETE_DENIED"
        );
    }

    await todo.deleteOne();

    return sendResponse(
        res,
        null,
        "Todo deleted successfully"
    );
};

// ======================================================
// EXPORT CONTROLLERS WITH ERROR HANDLING
// ======================================================

export const createTodo = handleController(createTodoHandler);
export const getTodos = handleController(getTodosHandler);
export const getUserTodosForAdmin = handleController(getUserTodosForAdminHandler);
export const getTodoById = handleController(getTodoByIdHandler);
export const updateTodo = handleController(updateTodoHandler);
export const updateTodoStatus = handleController(updateTodoStatusHandler);
export const updateChecklistItem = handleController(updateChecklistItemHandler);
export const getTodoStats = handleController(getTodoStatsHandler);
export const deleteTodo = handleController(deleteTodoHandler);
