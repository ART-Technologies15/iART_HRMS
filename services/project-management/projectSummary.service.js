import { PROJECT_STATUS } from "../../constants/project-management/projectConstants.js";
import { hasFullAccess } from "../../policies/project-management/project.policy.js";
import * as projectRepo from "../../repositories/project-management/project.repository.js";
import * as taskRepo from "../../repositories/project-management/task.repository.js";
import { AppError } from "../../utils/AppError.js";

/**
 * Read-only project summary service exposed over HTTP (/api/pm/summary)
 * so HRMS Admin can display project counts, list, status, and progress
 * without importing any project-management code.
 */
export const getProjectSummary = async (actor) => {
    if (!hasFullAccess(actor)) {
        throw new AppError("Access denied. Only Admin and HR can view project summary.", 403);
    }

    const projects = await projectRepo.findAllByFilter(
        { isArchived: false },
        {
            select: "_id name code status priority client department startDate endDate createdAt",
            sort: { createdAt: -1 },
            lean: true,
        }
    );

    const projectIds = projects.map((p) => p._id);
    const taskCounts = projectIds.length
        ? await taskRepo.getCountsByProjects(projectIds)
        : [];
    const countMap = new Map(taskCounts.map((row) => [String(row._id), row]));

    const countsByStatus = Object.fromEntries(PROJECT_STATUS.map((s) => [s, 0]));
    const items = projects.map((p) => {
        if (p.status in countsByStatus) countsByStatus[p.status] += 1;
        const stats = countMap.get(String(p._id));
        const totalTasks = stats?.total || 0;
        const completedTasks = stats?.done || 0;
        const progress = totalTasks > 0 ? Math.round((completedTasks / totalTasks) * 100) : 0;

        return {
            _id: p._id,
            name: p.name,
            code: p.code,
            status: p.status,
            priority: p.priority,
            client: p.client || null,
            department: p.department || null,
            startDate: p.startDate || null,
            endDate: p.endDate || null,
            totalTasks,
            completedTasks,
            progress,
        };
    });

    return {
        totalProjects: items.length,
        countsByStatus,
        projects: items,
    };
};

export const getClientProjectUsage = async (actor, clientId) => {
    if (!hasFullAccess(actor)) {
        throw new AppError("Access denied. Only Admin and HR can view client project usage.", 403);
    }

    const projectCount = await projectRepo.countByFilter({
        client: clientId,
    });

    return {
        clientId,
        projectCount,
        hasProjects: projectCount > 0,
    };
};
