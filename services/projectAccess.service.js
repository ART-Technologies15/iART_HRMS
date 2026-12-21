import User from "../models/Users.js";
import * as projectRepo from "../repositories/project.repository.js";
import * as projectMemberRepo from "../repositories/projectMember.repository.js";
import {
    canManageProject as canManageProjectPolicy,
    canViewProject as canViewProjectPolicy,
    extractId,
    hasFullAccess,
} from "../policies/project.policy.js";
import { AppError } from "../utils/AppError.js";

/**
 * Load an active (non-archived) project or throw 404.
 *
 * @param {string} projectId
 * @param {{ path: string, select: string } | null} [populate=null]
 */
export const requireProject = async (projectId, populate = null) => {
    const project = await projectRepo.findActiveById(projectId, populate);
    if (!project) throw new AppError("Project not found", 404);
    return project;
};

/**
 * Fetch the user's active membership record in a project, if any.
 *
 * @param {unknown} projectId
 * @param {unknown} userId
 */
export const getUserMembership = async (projectId, userId) => {
    const rows = await projectMemberRepo.findActiveByUser(userId, "project role status");
    const targetId = String(projectId);
    return rows.find((r) => String(r.project) === targetId) || null;
};

/**
 * Load project and verify user can view/participate in it (throws 404/403).
 */
export const requireProjectAccess = async (projectId, user) => {
    const project = await requireProject(projectId);
    const membership = await getUserMembership(project._id, user._id);
    if (!canViewProjectPolicy(user, project, membership)) {
        throw new AppError("Not authorized", 403);
    }
    return { project, membership };
};

/**
 * Load project and verify user can manage it (throws 404/403).
 */
export const requireProjectManage = async (projectId, user) => {
    const project = await requireProject(projectId);
    const membership = await getUserMembership(project._id, user._id);
    if (!canManageProjectPolicy(user, project, membership)) {
        throw new AppError("Not authorized", 403);
    }
    return { project, membership };
};

/**
 * Check whether user is a member of an already-loaded project.
 */
export const isProjectMember = async (user, project) => {
    if (!user || !project) return false;
    if (hasFullAccess(user)) return true;
    if (project.assignmentType === "all") return true;
    if (extractId(project.manager) === String(user._id)) return true;
    return projectMemberRepo.existsActive(project._id, user._id);
};

/**
 * Check whether user can manage an already-loaded project.
 */
export const canManageProject = async (user, project) => {
    if (!user || !project) return false;
    if (hasFullAccess(user)) return true;
    if (extractId(project.manager) === String(user._id)) return true;
    return projectMemberRepo.existsActiveWithRole(project._id, user._id, "lead");
};

/**
 * Get all active non-archived projects accessible to the user, along with
 * a Map<projectId, membership> for synchronous policy checks.
 *
 * @param {{ _id: unknown, role?: string }} user
 */
export const getAccessibleProjectsWithMemberships = async (user) => {
    const memberships = await projectMemberRepo.findActiveByUser(user._id, "project role status");
    const membershipMap = new Map(
        memberships.map((m) => [String(m.project), m])
    );

    const filter = { isArchived: false };
    if (!hasFullAccess(user)) {
        const memberProjectIds = memberships.map((m) => m.project);
        filter.$or = [
            { assignmentType: "all" },
            { _id: { $in: memberProjectIds } },
            { manager: user._id },
        ];
    }

    const projects = await projectRepo.findAllByFilter(filter, {
        select: "_id name code status priority manager assignmentType startDate endDate",
        sort: { createdAt: -1 },
    });

    return { projects, membershipMap };
};

/**
 * Return accessible project IDs for the given user.
 */
export const getAccessibleProjectIds = async (user) => {
    const { projects } = await getAccessibleProjectsWithMemberships(user);
    return projects.map((p) => p._id);
};

/**
 * Subset of candidateIds that are eligible to be assigned tasks in `project`.
 *
 * @param {{ _id: unknown, assignmentType?: string, manager?: unknown }} project
 * @param {string[]} candidateIds
 * @returns {Promise<string[]>}
 */
export const getEligibleUserIds = async (project, candidateIds) => {
    if (!candidateIds.length) return [];

    if (project.assignmentType === "all") {
        const users = await User.find({
            _id: { $in: candidateIds },
            isActive: true,
        })
            .select("_id")
            .lean();
        return users.map((u) => String(u._id));
    }

    const memberIds = await projectMemberRepo.findActiveUserIdsByProject(
        project._id,
        candidateIds
    );
    const eligibleSet = new Set(memberIds);

    // Ensure the project manager is always considered eligible even if their member row was absent
    const managerId = extractId(project.manager);
    if (managerId && candidateIds.includes(managerId) && !eligibleSet.has(managerId)) {
        const managerActive = await User.exists({ _id: managerId, isActive: true });
        if (managerActive) eligibleSet.add(managerId);
    }

    return candidateIds.filter((id) => eligibleSet.has(id));
};

/**
 * Count eligible members in a project (respecting assignmentType).
 */
export const countEligibleUsers = async (project) => {
    if (project.assignmentType === "all") {
        return User.countDocuments({ isActive: true });
    }
    return projectMemberRepo.countActiveByProject(project._id);
};

/**
 * Return formatted member list for task filter / assignee pickers:
 * [{ _id, name, employeeId, profilePhoto, projectRole }].
 */
export const getProjectMembersForPicker = async (project) => {
    const managerId = extractId(project.manager);

    if (project.assignmentType === "all") {
        const users = await User.find({ isActive: true })
            .select("name employeeId profilePhoto")
            .sort({ name: 1 })
            .lean();
        return users.map((u) => ({
            _id: u._id,
            name: u.name,
            employeeId: u.employeeId,
            profilePhoto: u.profilePhoto || null,
            projectRole: managerId && String(u._id) === managerId ? "manager" : "member",
        }));
    }

    const rows = await projectMemberRepo.findActiveByProject(project._id, {
        populateUser: true,
    });

    const list = [];
    const seen = new Set();
    for (const row of rows) {
        if (!row.user) continue;
        const uid = String(row.user._id);
        seen.add(uid);
        list.push({
            _id: row.user._id,
            name: row.user.name,
            employeeId: row.user.employeeId,
            profilePhoto: row.user.profilePhoto || null,
            projectRole: managerId && uid === managerId ? "manager" : row.role,
        });
    }

    if (managerId && !seen.has(managerId)) {
        const mgr = await User.findOne({ _id: managerId, isActive: true })
            .select("name employeeId profilePhoto")
            .lean();
        if (mgr) {
            list.unshift({
                _id: mgr._id,
                name: mgr.name,
                employeeId: mgr.employeeId,
                profilePhoto: mgr.profilePhoto || null,
                projectRole: "manager",
            });
        }
    }

    return list;
};

/**
 * Determine display role of the user inside a project ("manager" | membership.role | "member").
 */
export const resolveMyProjectRole = (user, project, membership) => {
    const managerId = extractId(project.manager);
    if (managerId && managerId === String(user._id)) return "manager";
    if (membership?.role) return membership.role;
    if (hasFullAccess(user)) return user.role;
    return "member";
};
