import { isAdmin, isAdminOrHr } from "../../constants/roles.js";

/**
 * Authorization policies for personal/assigned Todo tasks.
 */

export const isTodoManager = (user) => isAdminOrHr(user);

export const canViewTodo = (todo, user, userId) => {
    if (isTodoManager(user)) return true;
    const isAssignee = todo.assignedTo?.toString() === userId;
    const isCreator = todo.createdBy?.toString() === userId;
    return isAssignee || isCreator;
};

export const canEditTodoDetails = (todo, user, userId) =>
    isTodoManager(user) || todo.createdBy?.toString() === userId;

export const canDeleteTodo = (todo, user, userId) => {
    if (isAdmin(user)) return true;
    if (!userId) return false;
    return (
        todo.createdBy?.toString() === userId &&
        todo.assignedTo?.toString() === userId
    );
};
