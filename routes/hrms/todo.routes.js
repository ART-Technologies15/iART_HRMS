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
} from "../../controller/hrms/todo.controller.js";
import { protect } from "../../middleware/authMiddleware.js";
import { authorizeRoles } from "../../middleware/hrms/rbacMiddleware.js";
import { ADMIN_ONLY } from "../../constants/roles.js";

const router = Router();

router.use(protect);

router.get("/stats", getTodoStats);

// Admin: view any user's todo list
router.get(
    "/user/:userId",
    authorizeRoles(ADMIN_ONLY, {
        message: "Only Admin can view another user's tasks",
        extra: { code: "ADMIN_ONLY" },
    }),
    getUserTodosForAdmin
);

router.route("/").get(getTodos).post(createTodo);

router.patch("/:id/status", updateTodoStatus);

router.patch("/:id/checklist/:itemId", updateChecklistItem);

router.route("/:id").get(getTodoById).patch(updateTodo).delete(deleteTodo);

export default router;
