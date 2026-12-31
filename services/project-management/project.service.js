import User from "../../models/Users.js";
import { PROJECT_LIMITS } from "../../config/project-management/projectPolicy.js";
import {
    canCreateOrArchiveProject,
    canManageProject as canManageProjectPolicy,
    hasFullAccess,
    isClientActor,
} from "../../policies/project-management/project.policy.js";
import { VISIBILITY } from "../../constants/project-management/projectConstants.js";
import * as projectRepo from "../../repositories/project-management/project.repository.js";
import * as projectMemberRepo from "../../repositories/project-management/projectMember.repository.js";
import * as taskRepo from "../../repositories/project-management/task.repository.js";
import {
    countEligibleUsers,
    requireProject,
    requireProjectAccess,
    requireProjectManage,
} from "./projectAccess.service.js";
import * as projectStatusService from "./projectStatus.service.js";
import * as taskAssignmentService from "./taskAssignment.service.js";
import { AppError } from "../../utils/AppError.js";
import { escapeRegex } from "../../utils/escapeRegex.js";
import { buildPageMeta } from "../../utils/pagination.js";
import { uniqueIds } from "../../validators/common.validator.js";

/**
 * Synchronize active members of a "specific" project to match `memberIds`
 * (plus the project manager, who is always retained as a lead).
 */
export const syncProjectMembers = async (project, memberIds, actorId) => {
    const wanted = new Set(uniqueIds(memberIds));
    const managerId = project.manager ? String(project.manager) : null;
    if (managerId) wanted.add(managerId);

    const validUsers = await User.find({
        _id: { $in: [...wanted] },
        isActive: true,
    })
        .select("_id")
        .lean();
    const validIds = new Set(validUsers.map((u) => String(u._id)));

    if (validUsers.length > 0) {
        await projectMemberRepo.bulkUpsertActive(
            validUsers.map((u) => {
                const isManager = managerId && String(u._id) === managerId;
                return {
                    updateOne: {
                        filter: { project: project._id, user: u._id },
                        update: {
                            $set: {
                                status: "active",
                                removedAt: null,
                                assignedBy: actorId,
                                ...(isManager ? { role: "lead" } : {}),
                            },
                            $setOnInsert: {
                                assignedAt: new Date(),
                                ...(isManager ? {} : { role: "member" }),
                            },
                        },
                        upsert: true,
                    },
                };
            })
        );
    }

    const current = await projectMemberRepo.findActiveByProject(project._id);
    const toRemove = current
        .map((m) => String(m.user))
        .filter((id) => !validIds.has(id));

    if (toRemove.length > 0) {
        await projectMemberRepo.deactivateByUsers(project._id, toRemove);
        await taskAssignmentService.deactivateProjectMemberAssignments(
            project._id,
            toRemove,
            actorId
        );
    }

    return { total: validIds.size, removed: toRemove.length };
};

const PROJECT_CODE_PREFIX = "IART-PROJ-";
const PROJECT_CODE_REGEX = /^IART-PROJ-\d+$/i;
const MAX_CODE_RETRIES = 3;

/**
 * Generate the next sequential project code (IART-PROJ-1, IART-PROJ-2, ...).
 * Intentionally includes soft-deleted (isArchived: true) projects so numbers are never reused.
 */
export const generateNextProjectCode = async () => {
    const prefixLength = PROJECT_CODE_PREFIX.length;
    const [last] = await projectRepo.aggregate([
        {
            $match: {
                code: { $regex: PROJECT_CODE_REGEX },
            },
        },
        {
            $addFields: {
                codeNumber: {
                    $toInt: {
                        $substrCP: [
                            "$code",
                            prefixLength,
                            { $subtract: [{ $strLenCP: "$code" }, prefixLength] },
                        ],
                    },
                },
            },
        },
        { $sort: { codeNumber: -1 } },
        { $limit: 1 },
    ]);

    const nextNumber = last?.codeNumber ? last.codeNumber + 1 : 1;
    return `${PROJECT_CODE_PREFIX}${nextNumber}`;
};

/**
 * Create a new project, seed its 5 default statuses (rolling back project
 * creation if status seeding fails), and add initial members.
 */
export const createProject = async (user, payload) => {
    if (!canCreateOrArchiveProject(user)) {
        throw new AppError("Not authorized", 403);
    }

    const manager = payload.manager ?? payload.managerId ?? null;
    const assignmentType = payload.assignmentType ?? "specific";

    // Always generate project code on the backend; ignore any code sent by frontend.
    let project;
    for (let attempt = 1; attempt <= MAX_CODE_RETRIES; attempt += 1) {
        const code = await generateNextProjectCode();
        try {
            project = await projectRepo.create({
                name: payload.name,
                code,
                description: payload.description ?? "",
                status: payload.status ?? "planning",
                priority: payload.priority ?? "medium",
                startDate: payload.startDate ?? null,
                endDate: payload.endDate ?? null,
                department: payload.department ?? null,
                client: payload.client ?? null,
                manager,
                assignmentType,
                tags: payload.tags ?? [],
                createdBy: user._id,
            });
            break;
        } catch (err) {
            const isDuplicateCode =
                err?.code === 11000 &&
                (err?.keyPattern?.code || String(err?.message || "").includes("code"));
            if (isDuplicateCode && attempt < MAX_CODE_RETRIES) {
                continue;
            }
            throw err;
        }
    }

    try {
        await projectStatusService.seedDefaults(project, user._id);
    } catch (err) {
        await projectRepo.deleteById(project._id).catch(() => {});
        throw err;
    }

    if (assignmentType === "specific") {
        const toAdd = new Set(payload.memberIds || []);
        if (manager) toAdd.add(String(manager));

        if (toAdd.size > 0) {
            const validUsers = await User.find({
                _id: { $in: [...toAdd] },
                isActive: true,
            })
                .select("_id")
                .lean();

            if (validUsers.length > 0) {
                await projectMemberRepo.insertMany(
                    validUsers.map((u) => ({
                        project: project._id,
                        user: u._id,
                        role: manager && String(u._id) === String(manager) ? "lead" : "member",
                        assignedBy: user._id,
                    }))
                );
            }
        }
    }

    return project;
};

/**
 * List projects accessible to the user with filters & pagination.
 */
export const getProjects = async (user, query) => {
    const { status, priority, department, client, search, page, limit } = query;
    const skip = (page - 1) * limit;

    const filter = { isArchived: false };
    if (status) filter.status = status;
    if (priority) filter.priority = priority;
    if (department) filter.department = department;
    if (client && !isClientActor(user)) filter.client = client;

    if (search) {
        const rx = new RegExp(escapeRegex(search), "i");
        filter.$or = [{ name: rx }, { code: rx }];
    }

    if (isClientActor(user)) {
        filter.client = user._id;
    } else if (!hasFullAccess(user)) {
        const memberships = await projectMemberRepo.findActiveByUser(user._id, "project");
        filter.$and = [
            {
                $or: [
                    { assignmentType: "all" },
                    { _id: { $in: memberships.map((m) => m.project) } },
                    { manager: user._id },
                ],
            },
        ];
    }

    const [projects, total] = await Promise.all([
        projectRepo.findByFilter(filter, {
            sort: { createdAt: -1 },
            skip,
            limit,
            populate: { path: "manager", select: "name employeeId" },
        }),
        projectRepo.countByFilter(filter),
    ]);

    return {
        projects,
        ...buildPageMeta(total, page, limit),
    };
};

/**
 * Get project details with task status breakdown and member count.
 */
export const getProjectById = async (projectId, user) => {
    const { project, membership } = await requireProjectAccess(projectId, user);
    await project.populate("manager", "name employeeId");
    await projectStatusService.ensureDefaultStatuses(project._id, project.createdBy);

    const canManage = canManageProjectPolicy(user, project, membership);

    const visibilityFilter = isClientActor(user) ? { visibility: VISIBILITY.CLIENT } : {};

    const [taskStats, memberCount] = await Promise.all([
        taskRepo.getProjectTaskStats(project._id, visibilityFilter),
        countEligibleUsers(project),
    ]);

    return { project, taskStats, memberCount, canManage };
};

/**
 * Update project details and optionally sync members.
 */
export const updateProject = async (projectId, user, payload) => {
    const { project } = await requireProjectManage(projectId, user);

    const effectiveStart =
        payload.startDate !== undefined ? payload.startDate : project.startDate;
    const effectiveEnd =
        payload.endDate !== undefined ? payload.endDate : project.endDate;
    if (effectiveStart && effectiveEnd && effectiveEnd < effectiveStart) {
        throw new AppError("endDate cannot be earlier than startDate", 400);
    }

    const allowed = [
        "name",
        "description",
        "priority",
        "startDate",
        "endDate",
        "department",
        "client",
        "manager",
        "tags",
        "assignmentType",
        "status",
    ];
    for (const key of allowed) {
        if (payload[key] !== undefined) project[key] = payload[key];
    }
    if (payload.manager === undefined && payload.managerId !== undefined) {
        project.manager = payload.managerId || null;
    }

    project.updatedBy = user._id;
    await project.save();

    if (project.assignmentType === "specific") {
        if (Array.isArray(payload.memberIds)) {
            await syncProjectMembers(project, payload.memberIds, user._id);
        } else if (project.manager) {
            await projectMemberRepo.upsertActiveMember(project._id, project.manager, {
                role: "lead",
                assignedBy: user._id,
            });
        }
    }

    return project;
};

/**
 * Update a project's lifecycle status (planning/active/on_hold/completed/cancelled).
 */
export const updateProjectStatus = async (projectId, user, { status, remark }) => {
    const { project } = await requireProjectManage(projectId, user);

    if (project.status !== status) {
        project.statusHistory.push({
            from: project.status,
            to: status,
            changedBy: user._id,
            remark: remark || "",
        });
        if (project.statusHistory.length > PROJECT_LIMITS.TASK_HISTORY_SLICE) {
            project.statusHistory = project.statusHistory.slice(
                -PROJECT_LIMITS.TASK_HISTORY_SLICE
            );
        }
        project.status = status;
        project.completedAt = status === "completed" ? new Date() : null;
        project.updatedBy = user._id;
        await project.save();
    }

    return project;
};

/**
 * Soft-archive a project and all of its tasks (admin/hr only).
 */
export const archiveProject = async (projectId, user) => {
    if (!canCreateOrArchiveProject(user)) {
        throw new AppError("Not authorized", 403);
    }

    const project = await requireProject(projectId);
    project.isArchived = true;
    project.updatedBy = user._id;
    await project.save();

    await taskRepo.archiveByProject(project._id, user._id);
};

/**
 * List members of a project (or all active users if assignmentType === "all").
 */
export const getProjectMembers = async (projectId, user) => {
    const { project } = await requireProjectAccess(projectId, user);

    if (project.assignmentType === "all") {
        const users = await User.find({ isActive: true })
            .select("name employeeId department designation profilePhoto")
            .sort({ name: 1 })
            .lean();
        return { assignmentType: "all", members: users };
    }

    const members = await projectMemberRepo.findActiveByProject(project._id, {
        populateUser: true,
    });
    return { assignmentType: "specific", members };
};

/**
 * Add or reactivate members on a "specific" project.
 */
export const addProjectMembers = async (projectId, user, { userIds, role = "member" }) => {
    const { project } = await requireProjectManage(projectId, user);

    if (project.assignmentType === "all") {
        throw new AppError(
            "Project is assigned to all employees; switch to 'specific' to manage members",
            400
        );
    }

    const users = await User.find({ _id: { $in: userIds }, isActive: true })
        .select("_id")
        .lean();
    if (!users.length) {
        throw new AppError("No valid active users found", 404);
    }

    await projectMemberRepo.bulkUpsertActive(
        users.map((u) => ({
            updateOne: {
                filter: { project: project._id, user: u._id },
                update: {
                    $set: {
                        role,
                        status: "active",
                        removedAt: null,
                        assignedBy: user._id,
                    },
                    $setOnInsert: { assignedAt: new Date() },
                },
                upsert: true,
            },
        }))
    );

    return { added: users.length };
};

/**
 * Remove a member from a project and deactivate their task assignments with activity.
 */
export const removeProjectMember = async (projectId, targetUserId, user) => {
    const { project } = await requireProjectManage(projectId, user);

    const member = await projectMemberRepo.deactivateSingle(project._id, targetUserId);
    if (!member) {
        throw new AppError("Member not found", 404);
    }

    await taskAssignmentService.deactivateProjectMemberAssignments(
        project._id,
        targetUserId,
        user._id
    );
};
