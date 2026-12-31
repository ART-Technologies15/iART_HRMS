import * as todoRepo from "../../repositories/hrms/todo.repository.js";
import * as userRepo from "../../repositories/user.repository.js";
import {
    canDeleteTodo,
    canEditTodoDetails,
    canViewTodo,
    isTodoManager,
} from "../../policies/hrms/todo.policy.js";
import {
    TODO_SORT_FIELDS,
    todoError,
    validateChecklist,
    validateCompletionNote,
    validateTodoDate,
    validateTodoDescription,
    validateTodoPriority,
    validateTodoStatus,
    validateTodoTitle,
} from "../../validators/hrms/todo.validator.js";
import { buildPaginationMeta } from "../../utils/pagination.js";
import { buildSearchRegex, isValidObjectId } from "../../utils/request.js";

const assertObjectId = (id, field = "ID") => {
    if (!id || !isValidObjectId(id)) {
        throw todoError(`Invalid ${field}`, 400, "INVALID_ID");
    }
};

const getTodoOrFail = async (id) => {
    assertObjectId(id, "Todo ID");
    const todo = await todoRepo.findById(id);
    if (!todo) throw todoError("Todo not found", 404, "TODO_NOT_FOUND");
    return todo;
};

const ensureCanView = (todo, user, userId) => {
    if (!canViewTodo(todo, user, userId)) {
        throw todoError("You are not authorized to access this task", 403, "TODO_ACCESS_DENIED");
    }
};

const updateCompletionStatus = (todo) => {
    todo.completedAt = todo.status === "completed" ? todo.completedAt || new Date() : null;
};

export const createTodo = async (user, userId, body) => {
    if (!userId) throw todoError("Authentication required", 401, "UNAUTHENTICATED");

    const { title, description, priority, dueDate, checklist, assignedTo } = body;

    const cleanTitle = validateTodoTitle(title, "Task title is required");
    const cleanDescription =
        description !== undefined ? validateTodoDescription(description) : "";

    const taskPriority = priority || "medium";
    validateTodoPriority(taskPriority);

    const parsedDueDate = validateTodoDate(dueDate, "due date");
    if (checklist !== undefined) validateChecklist(checklist);

    let assigneeId = userId;
    if (isTodoManager(user) && assignedTo) {
        assertObjectId(assignedTo, "Assigned employee ID");
        assigneeId = assignedTo;
    }

    const employee = await userRepo.findOne(
        { _id: assigneeId, isActive: true },
        { select: "_id" }
    );
    if (!employee) {
        throw todoError("Assigned employee not found or inactive", 404, "ASSIGNEE_NOT_FOUND");
    }

    const todo = await todoRepo.create({
        title: cleanTitle,
        description: cleanDescription,
        priority: taskPriority,
        dueDate: parsedDueDate,
        checklist: checklist || [],
        createdBy: userId,
        assignedTo: assigneeId,
        updatedBy: userId,
    });

    return todoRepo.findByIdPopulated(todo._id);
};

export const listTodosForAssignee = async (assigneeId, queryParams = {}, extraData = {}) => {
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
    } = queryParams;

    const currentPage = Math.max(1, parseInt(page, 10) || 1);
    const perPage = Math.min(100, Math.max(1, parseInt(limit, 10) || 10));

    const filter = { assignedTo: assigneeId };

    if (status) {
        validateTodoStatus(status);
        filter.status = status;
    }
    if (priority) {
        validateTodoPriority(priority);
        filter.priority = priority;
    }
    if (search?.trim()) {
        const searchRegex = buildSearchRegex(search.trim());
        filter.$or = [{ title: searchRegex }, { description: searchRegex }];
    }

    if (from || to) {
        const dateFilter = {};
        if (from) dateFilter.$gte = validateTodoDate(from, "from date");
        if (to) dateFilter.$lte = validateTodoDate(to, "to date");

        if (dateFilter.$gte && dateFilter.$lte && dateFilter.$gte > dateFilter.$lte) {
            throw todoError(
                "From date must be before or equal to To date",
                400,
                "INVALID_DATE_RANGE"
            );
        }
        filter.dueDate = dateFilter;
    }

    if (!TODO_SORT_FIELDS.includes(sortBy)) {
        throw todoError("Invalid sorting field", 400, "INVALID_SORT_FIELD");
    }

    const sort = { [sortBy]: sortOrder === "desc" ? -1 : 1 };

    const [todos, total] = await Promise.all([
        todoRepo.findPaginatedPopulated(filter, {
            sort,
            skip: (currentPage - 1) * perPage,
            limit: perPage,
        }),
        todoRepo.countDocuments(filter),
    ]);

    return {
        ...extraData,
        todos,
        pagination: buildPaginationMeta(total, currentPage, perPage, { includeFlags: true }),
    };
};

export const getUserTodosForAdmin = async (targetUserId, queryParams) => {
    assertObjectId(targetUserId, "User ID");

    const employee = await userRepo.findById(targetUserId, {
        select: "name employeeId designation department profilePhoto isActive",
        lean: true,
    });
    if (!employee) throw todoError("User not found", 404, "USER_NOT_FOUND");

    return listTodosForAssignee(targetUserId, queryParams, { employee });
};

export const getTodoById = async (id, user, userId) => {
    const todo = await getTodoOrFail(id);
    ensureCanView(todo, user, userId);
    return todoRepo.findByIdPopulated(todo._id);
};

export const updateTodo = async (id, user, userId, body) => {
    const todo = await getTodoOrFail(id);
    ensureCanView(todo, user, userId);

    const {
        title,
        description,
        priority,
        dueDate,
        assignedTo,
        checklist,
        completionNote,
        status,
    } = body;

    if (!canEditTodoDetails(todo, user, userId)) {
        const attemptedDetailUpdate =
            title !== undefined ||
            description !== undefined ||
            priority !== undefined ||
            dueDate !== undefined ||
            assignedTo !== undefined ||
            checklist !== undefined;

        if (attemptedDetailUpdate) {
            throw todoError(
                "You are not authorized to edit task details",
                403,
                "TODO_EDIT_DENIED"
            );
        }
    }

    if (title !== undefined) todo.title = validateTodoTitle(title, "Task title cannot be empty");
    if (description !== undefined) todo.description = validateTodoDescription(description);
    if (priority !== undefined) {
        validateTodoPriority(priority);
        todo.priority = priority;
    }
    if (dueDate !== undefined) todo.dueDate = validateTodoDate(dueDate, "due date");

    if (assignedTo !== undefined) {
        const currentAssignedTo = todo.assignedTo?._id
            ? todo.assignedTo._id.toString()
            : todo.assignedTo.toString();
        const newAssignedTo = assignedTo.toString();

        if (currentAssignedTo !== newAssignedTo) {
            if (!isTodoManager(user)) {
                throw todoError(
                    "Only Admin or HR can reassign tasks",
                    403,
                    "TASK_REASSIGN_DENIED"
                );
            }

            const activeUser = await userRepo.findOne(
                { _id: newAssignedTo, isActive: true },
                { select: "_id" }
            );
            if (!activeUser) {
                throw todoError(
                    "Assigned user not found or inactive",
                    404,
                    "ASSIGNEE_NOT_FOUND"
                );
            }
            todo.assignedTo = newAssignedTo;
        }
    }

    if (checklist !== undefined) {
        validateChecklist(checklist);
        todo.checklist = checklist;
    }
    if (completionNote !== undefined) {
        todo.completionNote = validateCompletionNote(completionNote);
    }
    if (status !== undefined) {
        validateTodoStatus(status);
        todo.status = status;
        updateCompletionStatus(todo);
    }

    todo.updatedBy = userId;
    await todo.save();

    return todoRepo.findByIdPopulated(todo._id);
};

export const updateTodoStatus = async (id, user, userId, { status, completionNote }) => {
    validateTodoStatus(status);
    const todo = await getTodoOrFail(id);
    ensureCanView(todo, user, userId);

    todo.status = status;
    if (completionNote !== undefined) {
        todo.completionNote = validateCompletionNote(completionNote);
    }
    updateCompletionStatus(todo);
    todo.updatedBy = userId;

    await todo.save();
    return todo;
};

export const updateChecklistItem = async (id, itemId, user, userId, { isCompleted }) => {
    if (typeof isCompleted !== "boolean") {
        throw todoError("isCompleted must be a boolean", 400, "INVALID_CHECKLIST_STATUS");
    }

    const todo = await getTodoOrFail(id);
    ensureCanView(todo, user, userId);

    const checklistItem = todo.checklist.id(itemId);
    if (!checklistItem) {
        throw todoError("Checklist item not found", 404, "CHECKLIST_ITEM_NOT_FOUND");
    }

    checklistItem.isCompleted = isCompleted;
    checklistItem.completedAt = isCompleted ? new Date() : null;
    todo.updatedBy = userId;

    await todo.save();
    return todo;
};

export const getTodoStats = async (user, userId) => {
    const filter = isTodoManager(user) ? {} : { assignedTo: userId };
    const now = new Date();

    const [total, pending, inProgress, completed, cancelled, overdue] = await Promise.all([
        todoRepo.countDocuments(filter),
        todoRepo.countDocuments({ ...filter, status: "pending" }),
        todoRepo.countDocuments({ ...filter, status: "in_progress" }),
        todoRepo.countDocuments({ ...filter, status: "completed" }),
        todoRepo.countDocuments({ ...filter, status: "cancelled" }),
        todoRepo.countDocuments({
            ...filter,
            status: { $in: ["pending", "in_progress"] },
            dueDate: { $lt: now },
        }),
    ]);

    return { total, pending, inProgress, completed, cancelled, overdue };
};

export const deleteTodo = async (id, user, userId) => {
    const todo = await getTodoOrFail(id);
    if (!canDeleteTodo(todo, user, userId)) {
        throw todoError(
            "You can only delete tasks you created for yourself. Tasks assigned by someone else can only be deleted by an admin.",
            403,
            "TODO_DELETE_DENIED"
        );
    }
    await todo.deleteOne();
};
