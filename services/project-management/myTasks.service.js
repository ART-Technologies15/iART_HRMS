import mongoose from "mongoose";
import {
    CLOSED_STATUS_KINDS,
    STATUS_KINDS,
    VISIBILITY,
} from "../../constants/project-management/projectConstants.js";
import { isClientActor } from "../../policies/project-management/project.policy.js";
import { computeTaskPermissions } from "../../policies/project-management/task.policy.js";
import * as projectStatusRepo from "../../repositories/project-management/projectStatus.repository.js";
import * as taskRepo from "../../repositories/project-management/task.repository.js";
import * as taskAssignmentRepo from "../../repositories/project-management/taskAssignment.repository.js";
import * as taskCommentRepo from "../../repositories/project-management/taskComment.repository.js";
import User from "../../models/Users.js";
import {
    getAccessibleProjectsWithMemberships,
    getProjectMembersForPicker,
    requireProjectAccess,
    resolveMyProjectRole,
} from "./projectAccess.service.js";
import * as projectStatusService from "./projectStatus.service.js";
import { escapeRegex } from "../../utils/escapeRegex.js";
import { buildPageMeta } from "../../utils/pagination.js";

const toObjectId = (id) =>
    id instanceof mongoose.Types.ObjectId ? id : new mongoose.Types.ObjectId(String(id));

const emptyByKind = () =>
    Object.fromEntries(STATUS_KINDS.map((kind) => [kind, 0]));

/**
 * List accessible, non-archived projects with aggregated task counts
 * and the current user's role/task count.
 *
 * @param {{ _id: unknown, role?: string }} user
 */
export const getAccessibleProjects = async (user) => {
    const { projects, membershipMap } = await getAccessibleProjectsWithMemberships(user);
    if (!projects.length) return [];

    const projectIds = projects.map((p) => p._id);
    const clientActor = isClientActor(user);
    const visibilityFilter = clientActor ? { visibility: VISIBILITY.CLIENT } : {};

    const [projectTaskCounts, myTaskCounts] = await Promise.all([
        taskRepo.getCountsByProjects(projectIds, visibilityFilter),
        clientActor
            ? Promise.resolve([])
            : taskAssignmentRepo.countMyTasksByProjects(user._id, projectIds),
    ]);

    const taskCountMap = new Map(
        projectTaskCounts.map((row) => [String(row._id), row])
    );
    const mineMap = new Map(
        myTaskCounts.map((row) => [String(row._id), row.mine])
    );

    return projects.map((p) => {
        const pid = String(p._id);
        const counts = taskCountMap.get(pid);
        const total = counts?.total || 0;
        const done = counts?.done || 0;
        const cancelled = counts?.cancelled || 0;
        const open = Math.max(total - done - cancelled, 0);

        return {
            _id: p._id,
            name: p.name,
            code: p.code,
            status: p.status,
            myRole: resolveMyProjectRole(user, p, membershipMap.get(pid) || null),
            counts: {
                total,
                open,
                done,
                mine: mineMap.get(pid) || 0,
            },
        };
    });
};

const buildSortStage = (sort) => {
    if (sort === "created") return { createdAt: -1 };
    if (sort === "updated") return { updatedAt: -1 };
    if (sort === "priority") {
        return {
            priorityRank: 1,
            hasDueDate: 1,
            dueDate: 1,
            createdAt: -1,
        };
    }
    // Default "due": open tasks first, then dueDate asc nulls last, then createdAt desc
    return {
        isClosed: 1,
        hasDueDate: 1,
        dueDate: 1,
        createdAt: -1,
    };
};

/**
 * Shared task query engine for GET /my-tasks and GET /projects/:projectId/tasks.
 * Executes bounded batch queries (no N+1).
 *
 * @param {{ _id: unknown, role?: string }} user
 * @param {Record<string, unknown>} query
 */
export const queryTasks = async (user, query) => {
    const {
        project: projectId,
        user: userFilter,
        status,
        statusKind,
        priority,
        search,
        dueFrom,
        dueTo,
        overdue,
        topLevel,
        parentTask,
        section,
        visibility,
        sort = "due",
        page = 1,
        limit = 20,
    } = query;

    const clientActor = isClientActor(user);

    let targetProjects = [];
    let membershipMap = new Map();
    let singleProject = null;

    if (projectId) {
        const access = await requireProjectAccess(projectId, user);
        singleProject = access.project;
        await projectStatusService.ensureDefaultStatuses(
            singleProject._id,
            singleProject.createdBy
        );
        targetProjects = [singleProject];
        if (access.membership) {
            membershipMap.set(String(singleProject._id), access.membership);
        }
    } else {
        const accessible = await getAccessibleProjectsWithMemberships(user);
        targetProjects = accessible.projects;
        membershipMap = accessible.membershipMap;
    }

    if (!targetProjects.length) {
        return {
            tasks: [],
            ...buildPageMeta(0, page, limit),
            summary: { byKind: emptyByKind(), overdue: 0 },
        };
    }

    const projectMap = new Map(targetProjects.map((p) => [String(p._id), p]));
    const targetProjectIds = targetProjects.map((p) => toObjectId(p._id));

    const match = {
        project: { $in: targetProjectIds },
        isArchived: false,
    };

    // Clients can NEVER see internal tasks on list, search, or summary queries.
    if (clientActor) {
        match.visibility = VISIBILITY.CLIENT;
    } else if (visibility) {
        match.visibility = visibility;
    }

    if (userFilter) {
        const targetUserId =
            userFilter === "me" ? user._id : toObjectId(userFilter);
        const assignedRows = await taskAssignmentRepo.findTaskIdsByUser(
            targetUserId,
            targetProjectIds
        );
        match._id = { $in: assignedRows.map((r) => r.task) };
    }

    if (status) match.status = status;
    if (statusKind) match.statusKind = statusKind;
    if (priority) match.priority = priority;
    if (section) match.section = section;

    if (parentTask) {
        match.parentTask = toObjectId(parentTask);
    } else if (topLevel === true) {
        match.parentTask = null;
    }

    const andClauses = [];
    if (search) {
        const rx = new RegExp(escapeRegex(search), "i");
        andClauses.push({ $or: [{ title: rx }, { description: rx }] });
    }

    if (dueFrom || dueTo) {
        const dueRange = {};
        if (dueFrom) dueRange.$gte = dueFrom;
        if (dueTo) dueRange.$lte = dueTo;
        andClauses.push({ dueDate: dueRange });
    }

    const now = new Date();
    if (overdue === true) {
        andClauses.push({
            dueDate: { $ne: null, $lt: now },
            statusKind: { $nin: CLOSED_STATUS_KINDS },
        });
    } else if (overdue === false) {
        andClauses.push({
            $or: [
                { dueDate: null },
                { dueDate: { $gte: now } },
                { statusKind: { $in: CLOSED_STATUS_KINDS } },
            ],
        });
    }

    if (andClauses.length > 0) {
        match.$and = andClauses;
    }

    const skip = (page - 1) * limit;

    const addSortFieldsStage =
        sort === "due"
            ? {
                  $addFields: {
                      isClosed: {
                          $cond: [{ $in: ["$statusKind", CLOSED_STATUS_KINDS] }, 1, 0],
                      },
                      hasDueDate: {
                          $cond: [{ $eq: ["$dueDate", null] }, 1, 0],
                      },
                  },
              }
            : sort === "priority"
                ? {
                      $addFields: {
                          priorityRank: {
                              $switch: {
                                  branches: [
                                      { case: { $eq: ["$priority", "critical"] }, then: 0 },
                                      { case: { $eq: ["$priority", "high"] }, then: 1 },
                                      { case: { $eq: ["$priority", "medium"] }, then: 2 },
                                      { case: { $eq: ["$priority", "low"] }, then: 3 },
                                  ],
                                  default: 4,
                              },
                          },
                          hasDueDate: {
                              $cond: [{ $eq: ["$dueDate", null] }, 1, 0],
                          },
                      },
                  }
                : null;

    const taskSlicePipeline = [
        ...(addSortFieldsStage ? [addSortFieldsStage] : []),
        { $sort: buildSortStage(sort) },
        { $skip: skip },
        { $limit: limit },
    ];

    const [facetResult] = await taskRepo.aggregate([
        { $match: match },
        {
            $facet: {
                tasks: taskSlicePipeline,
                totalCount: [{ $count: "count" }],
                byKind: [
                    { $group: { _id: "$statusKind", count: { $sum: 1 } } },
                ],
                overdueCount: [
                    {
                        $match: {
                            dueDate: { $ne: null, $lt: now },
                            statusKind: { $nin: CLOSED_STATUS_KINDS },
                        },
                    },
                    { $count: "count" },
                ],
            },
        },
    ]);

    const rawTasks = facetResult?.tasks || [];
    const total = facetResult?.totalCount?.[0]?.count || 0;
    const byKind = emptyByKind();
    for (const row of facetResult?.byKind || []) {
        if (row._id in byKind) byKind[row._id] = row.count;
    }
    const overdueCount = facetResult?.overdueCount?.[0]?.count || 0;

    const taskIds = rawTasks.map((t) => t._id);
    const involvedProjectIds = singleProject
        ? [singleProject._id]
        : [...new Set(rawTasks.map((t) => String(t.project)))].map(toObjectId);
    const creatorIds = [...new Set(rawTasks.map((t) => String(t.createdBy)).filter(Boolean))];

    const commentFilter = clientActor ? { visibility: VISIBILITY.CLIENT } : {};
    const subtaskFilter = clientActor ? { visibility: VISIBILITY.CLIENT } : {};

    const [
        assignmentRows,
        projectStatuses,
        commentCounts,
        subtaskCounts,
        creators,
        pickerMembers,
    ] = await Promise.all([
        taskAssignmentRepo.findActiveByTasks(taskIds),
        involvedProjectIds.length
            ? projectStatusRepo.findActiveByProjects(involvedProjectIds)
            : Promise.resolve([]),
        taskCommentRepo.getCountsByTasks(taskIds, commentFilter),
        taskRepo.getSubtaskCounts(taskIds, subtaskFilter),
        creatorIds.length
            ? User.find({ _id: { $in: creatorIds } }).select("name employeeId profilePhoto").lean()
            : Promise.resolve([]),
        singleProject
            ? getProjectMembersForPicker(singleProject, { includeAdmins: clientActor })
            : Promise.resolve(null),
    ]);

    const assigneesByTask = new Map();
    for (const row of assignmentRows) {
        const key = String(row.task);
        if (!assigneesByTask.has(key)) assigneesByTask.set(key, []);
        assigneesByTask.get(key).push(row);
    }

    const statusLookup = new Map();
    const statusesByProject = new Map();
    for (const s of projectStatuses) {
        const pid = String(s.project);
        statusLookup.set(`${pid}:${s.key}`, s);
        if (!statusesByProject.has(pid)) statusesByProject.set(pid, []);
        statusesByProject.get(pid).push(s);
    }

    const creatorMap = new Map(creators.map((c) => [String(c._id), c]));
    const currentUserId = String(user._id);

    const formattedTasks = rawTasks.map((t) => {
        const tid = String(t._id);
        const pid = String(t.project);
        const proj = projectMap.get(pid);
        const membership = membershipMap.get(pid) || null;
        const taskAssignees = assigneesByTask.get(tid) || [];
        const statusDoc = statusLookup.get(`${pid}:${t.status}`);

        const isMine = taskAssignees.some(
            (a) => String(a.user?._id ?? a.user) === currentUserId
        );

        return {
            _id: t._id,
            title: t.title,
            description: t.description || "",
            priority: t.priority,
            dueDate: t.dueDate || null,
            startDate: t.startDate || null,
            completedAt: t.completedAt || null,
            section: t.section || null,
            visibility: t.visibility || VISIBILITY.INTERNAL,
            tags: t.tags || [],
            parentTask: t.parentTask || null,
            subtaskSummary: subtaskCounts[tid] || { total: 0, done: 0 },
            commentCount: commentCounts[tid] || 0,
            project: proj
                ? { _id: proj._id, name: proj.name, code: proj.code }
                : { _id: t.project, name: "", code: "" },
            status: statusDoc
                ? {
                      key: statusDoc.key,
                      label: statusDoc.label,
                      color: statusDoc.color,
                      kind: statusDoc.kind,
                  }
                : {
                      key: t.status,
                      label: t.status,
                      color: "#64748b",
                      kind: t.statusKind,
                  },
            assignees: taskAssignees.map((a) => ({
                user: a.user,
                assignedBy: a.assignedBy || null,
                assignedAt: a.assignedAt,
            })),
            createdBy: creatorMap.get(String(t.createdBy)) || {
                _id: t.createdBy,
                name: "",
            },
            isMine,
            permissions: computeTaskPermissions(
                user,
                proj,
                membership,
                t,
                taskAssignees
            ),
            createdAt: t.createdAt,
            updatedAt: t.updatedAt,
        };
    });

    const response = {
        tasks: formattedTasks,
        ...buildPageMeta(total, page, limit),
        summary: {
            byKind,
            overdue: overdueCount,
        },
    };

    if (singleProject) {
        const activeStatuses =
            statusesByProject.get(String(singleProject._id)) || [];
        response.meta = {
            statuses: activeStatuses.map((s) => ({
                key: s.key,
                label: s.label,
                color: s.color,
                kind: s.kind,
                order: s.order,
                isDefault: s.isDefault,
                isProtected: s.isProtected,
            })),
            members: pickerMembers || [],
        };
    }

    return response;
};
