import Todo from "../../models/hrms/Todo.js";

/**
 * Pure data-access methods for the Todo collection.
 */

const populateTodo = (query) =>
    query
        .populate("createdBy", "name employeeId profilePhoto")
        .populate("assignedTo", "name employeeId profilePhoto")
        .populate("updatedBy", "name employeeId");

export const create = (data) => Todo.create(data);

export const findById = (id) => Todo.findById(id);

export const findByIdPopulated = (id) => populateTodo(Todo.findById(id));

export const findPaginatedPopulated = (filter, { sort, skip, limit }) =>
    populateTodo(Todo.find(filter).sort(sort).skip(skip).limit(limit)).lean();

export const countDocuments = (filter = {}) => Todo.countDocuments(filter);
