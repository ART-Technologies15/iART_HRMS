import User from "../../models/Users.js";
import * as projectRepo from "../../repositories/project-management/project.repository.js";
import * as projectMemberRepo from "../../repositories/project-management/projectMember.repository.js";
import { ADMIN_ONLY } from "../../constants/roles.js";
import {
    canManageProject as canManageProjectPolicy,
    canViewProject as canViewProjectPolicy,
    extractId,
    hasFullAccess,
    isClientActor,
} from "../../policies/project-management/project.policy.js";
import { AppError } from "../../utils/AppError.js";

/**
 * Load an active (non-archived) project or throw 404.
 */
export const requireProject = async (projectId, populate = null) => {
    const project = await projectRepo.findActiveById(projectId, populate);
    if (!project) throw new AppError("Project not found", 404);
    return project;
};

/**
 * Fetch the staff user's active membership record in a project, if any.
 */
export const getUserMembership = async (projectId, userId) => {
    const rows = await projectMemberRepo.findActiveByUser(userId, "project role status");
    const targetId = String(projectId);
    return rows.find((r) => String(r.project) === targetId) || null;
};

/**
 * Load project and verify actor (staff or client) can view/participate in it.
 */
export const requireProjectAccess = async (projectId, actor) => {
    const project = await requireProject(projectId);
    const membership = isClientActor(actor)
        ? null
        : await getUserMembership(project._id, actor._id);
    if (!canViewProjectPolicy(actor, project, membership)) {
        throw new AppError("Not authorized", 403);
    }
    return { project, membership };
};

/**
 * Load project and verify actor is staff who can manage it (clients always 403).
 */
export const requireProjectManage = async (projectId, actor) => {
    const project = await requireProject(projectId);
    if (isClientActor(actor)) {
        throw new AppError("Not authorized", 403);
    }
    const membership = await getUserMembership(project._id, actor._id);
    if (!canManageProjectPolicy(actor, project, membership)) {
        throw new AppError("Not authorized", 403);
    }
    return { project, membership };
};

/**
 * Check whether actor can participate in an already-loaded project.
 */
export const isProjectMember = async (actor, project) => {
    if (!actor || !project) return false;
    if (isClientActor(actor)) return canViewProjectPolicy(actor, project, null);
    if (hasFullAccess(actor)) return true;
    if (project.assignmentType === "all") return true;
    if (extractId(project.manager) === String(actor._id)) return true;
    return projectMemberRepo.existsActive(project._id, actor._id);
};

/**
 * Check whether actor can manage an already-loaded project.
 */
export const canManageProject = async (actor, project) => {
    if (!actor || !project || isClientActor(actor)) return false;
    if (hasFullAccess(actor)) return true;
    if (extractId(project.manager) === String(actor._id)) return true;
    return projectMemberRepo.existsActiveWithRole(project._id, actor._id, "lead");
};

/**
 * Get all active non-archived projects accessible to the actor (staff or client),
 * along with a Map<projectId, membership> for synchronous policy checks.
 */
export const getAccessibleProjectsWithMemberships = async (actor) => {
    if (isClientActor(actor)) {
        const projects = await projectRepo.findAllByFilter(
            { isArchived: false, client: actor._id },
            {
                select: "_id name code status priority manager client assignmentType startDate endDate",
                sort: { createdAt: -1 },
            }
        );
        return { projects, membershipMap: new Map() };
    }

    const memberships = await projectMemberRepo.findActiveByUser(actor._id, "project role status");
    const membershipMap = new Map(
        memberships.map((m) => [String(m.project), m])
    );

    const filter = { isArchived: false };
    if (!hasFullAccess(actor)) {
        const memberProjectIds = memberships.map((m) => m.project);
        filter.$or = [
            { assignmentType: "all" },
            { _id: { $in: memberProjectIds } },
            { manager: actor._id },
        ];
    }

    const projects = await projectRepo.findAllByFilter(filter, {
        select: "_id name code status priority manager client assignmentType startDate endDate",
        sort: { createdAt: -1 },
    });

    return { projects, membershipMap };
};

export const getAccessibleProjectIds = async (actor) => {
    const { projects } = await getAccessibleProjectsWithMemberships(actor);
    return projects.map((p) => p._id);
};

/**
 * Subset of candidateIds (staff User IDs) eligible to be assigned tasks in `project`.
 * When `includeAdmins` is true (used when clients assign tasks), active admins are
 * eligible alongside project members and the project manager.
 */
export const getEligibleUserIds = async (project, candidateIds, { includeAdmins = false } = {}) => {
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

    const managerId = extractId(project.manager);
    if (managerId && candidateIds.includes(managerId) && !eligibleSet.has(managerId)) {
        const managerActive = await User.exists({ _id: managerId, isActive: true });
        if (managerActive) eligibleSet.add(managerId);
    }

    if (includeAdmins) {
        const remaining = candidateIds.filter((id) => !eligibleSet.has(id));
        if (remaining.length > 0) {
            const admins = await User.find({
                _id: { $in: remaining },
                role: { $in: ADMIN_ONLY },
                isActive: true,
            })
                .select("_id")
                .lean();
            for (const a of admins) eligibleSet.add(String(a._id));
        }
    }

    return candidateIds.filter((id) => eligibleSet.has(id));
};

export const countEligibleUsers = async (project) => {
    if (project.assignmentType === "all") {
        return User.countDocuments({ isActive: true });
    }
    return projectMemberRepo.countActiveByProject(project._id);
};

/**
 * Return formatted member list for task filter / assignee pickers.
 */
export const getProjectMembersForPicker = async (project, { includeAdmins = false } = {}) => {
    const managerId = extractId(project.manager);

    if (project.assignmentType === "all") {
        const users = await User.find({ isActive: true })
            .select("name employeeId profilePhoto role")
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
            seen.add(managerId);
            list.unshift({
                _id: mgr._id,
                name: mgr.name,
                employeeId: mgr.employeeId,
                profilePhoto: mgr.profilePhoto || null,
                projectRole: "manager",
            });
        }
    }

    if (includeAdmins) {
        const admins = await User.find({ role: { $in: ADMIN_ONLY }, isActive: true })
            .select("name employeeId profilePhoto role")
            .lean();
        for (const a of admins) {
            const aid = String(a._id);
            if (!seen.has(aid)) {
                seen.add(aid);
                list.push({
                    _id: a._id,
                    name: a.name,
                    employeeId: a.employeeId,
                    profilePhoto: a.profilePhoto || null,
                    projectRole: "admin",
                });
            }
        }
    }

    return list;
};

export const resolveMyProjectRole = (actor, project, membership) => {
    if (isClientActor(actor)) return "client";
    const managerId = extractId(project.manager);
    if (managerId && managerId === String(actor._id)) return "manager";
    if (membership?.role) return membership.role;
    if (hasFullAccess(actor)) return actor.role;
    return "member";
};
