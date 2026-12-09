import { Router } from "express";
import {
    createTodo,
    getTodos,
    getTodoById,
    updateTodo,
    updateTodoStatus,
    updateChecklistItem,
    getTodoStats,
    getUserTodosForAdmin,
    deleteTodo,
} from "../controller/todo.controller.js";

import { protect } from "../middleware/authMiddleware.js";
const router = Router();

router.use(protect);

router.get("/stats", getTodoStats);

// Admin: view any user's todo list
router.get("/user/:userId", getUserTodosForAdmin);

router.route("/")
    .get(getTodos)
    .post(createTodo);

router.patch("/:id/status", updateTodoStatus);

router.patch("/:id/checklist/:itemId", updateChecklistItem);

router.route("/:id")
    .get(getTodoById)
    .patch(updateTodo)
    .delete(deleteTodo);

export default router;