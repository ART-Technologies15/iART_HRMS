import * as todoService from "../../services/hrms/todo.service.js";
import { todoError } from "../../validators/hrms/todo.validator.js";
import { getAuthUserId } from "../../utils/request.js";

const sendResponse = (res, data = null, message = "Success", statusCode = 200) =>
    res.status(statusCode).json({ success: true, message, data });

const getUserIdStr = (req) => {
    const id = getAuthUserId(req);
    return id ? id.toString() : null;
};

const handleController = (controller) => async (req, res) => {
    try {
        await controller(req, res);
    } catch (error) {
        if (res.headersSent) return;

        let statusCode = error.statusCode || 500;
        let message = error.message || "Internal server error";
        let code = error.details?.code || error.code || "INTERNAL_SERVER_ERROR";

        if (error.name === "ValidationError") {
            statusCode = 400;
            message = error.message;
            code = "VALIDATION_ERROR";
        }
        if (error.name === "CastError") {
            statusCode = 400;
            message = "Invalid ID provided";
            code = "INVALID_ID";
        }
        if (error.code === 11000) {
            statusCode = 409;
            message = "A record with this value already exists";
            code = "DUPLICATE_RECORD";
        }

        if (statusCode >= 500) {
            console.error("[TODO_CONTROLLER_ERROR]", {
                method: req.method,
                url: req.originalUrl,
                userId: getUserIdStr(req),
                message: error.message,
                name: error.name,
                code: error.code,
                stack: error.stack,
                timestamp: new Date().toISOString(),
            });
        }

        return res.status(statusCode).json({
            success: false,
            message: statusCode >= 500 ? "Internal server error" : message,
            code,
        });
    }
};

export const createTodo = handleController(async (req, res) => {
    const todo = await todoService.createTodo(req.user, getUserIdStr(req), req.body);
    return sendResponse(res, todo, "Todo created successfully", 201);
});

export const getTodos = handleController(async (req, res) => {
    const userId = getUserIdStr(req);
    if (!userId) throw todoError("Authentication required", 401, "UNAUTHENTICATED");
    const data = await todoService.listTodosForAssignee(userId, req.query);
    return sendResponse(res, data, "Todos fetched successfully");
});

export const getUserTodosForAdmin = handleController(async (req, res) => {
    const data = await todoService.getUserTodosForAdmin(req.params.userId, req.query);
    return sendResponse(res, data, "Todos fetched successfully");
});

export const getTodoById = handleController(async (req, res) => {
    const todo = await todoService.getTodoById(req.params.id, req.user, getUserIdStr(req));
    return sendResponse(res, todo, "Todo fetched successfully");
});

export const updateTodo = handleController(async (req, res) => {
    const todo = await todoService.updateTodo(req.params.id, req.user, getUserIdStr(req), req.body);
    return sendResponse(res, todo, "Todo updated successfully");
});

export const updateTodoStatus = handleController(async (req, res) => {
    const todo = await todoService.updateTodoStatus(
        req.params.id,
        req.user,
        getUserIdStr(req),
        req.body
    );
    return sendResponse(res, todo, "Todo status updated successfully");
});

export const updateChecklistItem = handleController(async (req, res) => {
    const todo = await todoService.updateChecklistItem(
        req.params.id,
        req.params.itemId,
        req.user,
        getUserIdStr(req),
        req.body
    );
    return sendResponse(res, todo, "Checklist item updated successfully");
});

export const getTodoStats = handleController(async (req, res) => {
    const stats = await todoService.getTodoStats(req.user, getUserIdStr(req));
    return sendResponse(res, stats, "Todo statistics fetched successfully");
});

export const deleteTodo = handleController(async (req, res) => {
    await todoService.deleteTodo(req.params.id, req.user, getUserIdStr(req));
    return sendResponse(res, null, "Todo deleted successfully");
});
