import axiosInstance from "./axiosInstance";

// Get all todos with optional filters
export const getTodos = async (params = {}) => {
    try {
        const res = await axiosInstance.get("/todo", { params });
        return res.data;
    } catch (error) {
        return error.response?.data;
    }
};

// Create a new todo
export const createTodo = async (data) => {
    try {
        const res = await axiosInstance.post("/todo", data);
        return res.data;
    } catch (error) {
        return error.response?.data;
    }
};

// Get todo details by ID
export const getTodoById = async (id) => {
    try {
        const res = await axiosInstance.get(`/todo/${id}`);
        return res.data;
    } catch (error) {
        return error.response?.data;
    }
};

export const getUserTodosForAdmin = async (userId, params = {}) => {
    const res = await axiosInstance.get(`/todo/user/${userId}`, { params });
    return res.data;
};

// Update todo details
export const updateTodo = async (id, data) => {
    try {
        const res = await axiosInstance.patch(`/todo/${id}`, data);
        return res.data;
    } catch (error) {
        return error.response?.data;
    }
};

// Update todo status
export const updateTodoStatus = async (id, data) => {
    try {
        const res = await axiosInstance.patch(`/todo/${id}/status`, data);
        return res.data;
    } catch (error) {
        return error.response?.data;
    }
};

// Update checklist item
export const updateChecklistItem = async (id, itemId, data) => {
    try {
        const res = await axiosInstance.patch(
            `/todo/${id}/checklist/${itemId}`,
            data
        );
        return res.data;
    } catch (error) {
        return error.response?.data;
    }
};

// Get todo statistics
export const getTodoStats = async (params = {}) => {
    try {
        const res = await axiosInstance.get("/todo/stats", { params });
        return res.data;
    } catch (error) {
        return error.response?.data;
    }
};

// Delete todo by ID
export const deleteTodo = async (id) => {
    try {
        const res = await axiosInstance.delete(`/todo/${id}`);
        return res.data;
    } catch (error) {
        return error.response?.data;
    }
};
