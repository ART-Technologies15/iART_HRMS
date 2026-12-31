import dotenv from "dotenv";
import mongoose from "mongoose";
import Project from "../models/project-management/Project.js";
import ProjectStatus from "../models/project-management/ProjectStatus.js";
import Task from "../models/project-management/Task.js";
import TaskAssignment from "../models/project-management/Taskassignment.js";
import Activity from "../models/project-management/Activity.js";
import { DEFAULT_PROJECT_STATUSES } from "../constants/project-management/projectConstants.js";

dotenv.config();

const isDryRun = process.argv.includes("--dry-run");

const STATUS_MIGRATION_MAP = {
    todo: { status: "pending", statusKind: "open" },
    in_progress: { status: "progress", statusKind: "in_progress" },
    in_review: { status: "progress", statusKind: "in_progress" },
    blocked: { status: "pending", statusKind: "open" },
    done: { status: "complete", statusKind: "done" },
    cancelled: { status: "cancelled", statusKind: "cancelled" },
    // Already-migrated default keys (ensures statusKind stays consistent on re-runs)
    backlog: { status: "backlog", statusKind: "backlog" },
    pending: { status: "pending", statusKind: "open" },
    progress: { status: "progress", statusKind: "in_progress" },
    complete: { status: "complete", statusKind: "done" },
};

const runMigration = async () => {
    const uri = process.env.DB_URI || "mongodb://localhost:27017/attendacePortal";
    console.log(`[migration] Connecting to MongoDB (dryRun=${isDryRun})...`);
    await mongoose.connect(uri);

    const summary = {
        dryRun: isDryRun,
        projectsScanned: 0,
        statusesSeeded: 0,
        tasksStatusUpdated: 0,
        assignmentsUpdated: 0,
        assignmentTypeAllTasks: 0,
        assignmentTypeAllByProject: [],
        tasksAssignmentTypeRemoved: 0,
        indexesSynced: false,
    };

    try {
        /* 1. Seed the 5 default statuses for every existing project */
        const projects = await Project.find({}).select("_id name code createdBy").lean();
        summary.projectsScanned = projects.length;
        const projectMap = new Map(projects.map((p) => [String(p._id), p]));

        for (const project of projects) {
            const existingStatuses = await ProjectStatus.find({ project: project._id })
                .select("key")
                .lean();
            const existingKeys = new Set(existingStatuses.map((s) => s.key));

            const missing = DEFAULT_PROJECT_STATUSES.filter((def) => !existingKeys.has(def.key));
            if (missing.length > 0) {
                summary.statusesSeeded += missing.length;
                if (!isDryRun) {
                    await ProjectStatus.insertMany(
                        missing.map((def) => ({
                            project: project._id,
                            key: def.key,
                            label: def.label,
                            kind: def.kind,
                            color: def.color,
                            order: def.order,
                            isDefault: def.isDefault,
                            isProtected: def.isProtected,
                            isActive: true,
                            createdBy: project.createdBy || null,
                        })),
                        { ordered: false }
                    );
                }
            }
        }
        console.log(
            `[migration] Step 1: Scanned ${summary.projectsScanned} projects; ${
                isDryRun ? "would seed" : "seeded"
            } ${summary.statusesSeeded} default status rows.`
        );

        /* 2. Map legacy task statuses + ensure statusKind */
        const allTasks = await Task.collection
            .find({}, { projection: { _id: 1, project: 1, status: 1, statusKind: 1, completedAt: 1, createdBy: 1, assignmentType: 1 } })
            .toArray();

        const customStatuses = await ProjectStatus.find({}).select("project key kind").lean();
        const customStatusKindMap = new Map(
            customStatuses.map((s) => [`${s.project}:${s.key}`, s.kind])
        );

        const taskBulkOps = [];
        const taskCreatorMap = new Map();

        for (const t of allTasks) {
            taskCreatorMap.set(String(t._id), {
                createdBy: t.createdBy || null,
                project: t.project,
            });

            const mapped = STATUS_MIGRATION_MAP[t.status];
            const targetStatus = mapped ? mapped.status : t.status || "backlog";
            const targetKind =
                mapped?.statusKind ||
                customStatusKindMap.get(`${t.project}:${targetStatus}`) ||
                t.statusKind ||
                "open";

            const needsStatusChange =
                t.status !== targetStatus ||
                t.statusKind !== targetKind ||
                (targetKind === "done" && !t.completedAt) ||
                (targetKind !== "done" && t.completedAt != null);

            if (needsStatusChange) {
                summary.tasksStatusUpdated += 1;
                const setFields = {
                    status: targetStatus,
                    statusKind: targetKind,
                };
                if (targetKind === "done") {
                    setFields.completedAt = t.completedAt || new Date();
                } else if (t.completedAt != null) {
                    setFields.completedAt = null;
                }
                taskBulkOps.push({
                    updateOne: {
                        filter: { _id: t._id },
                        update: { $set: setFields },
                    },
                });
            }
        }

        if (!isDryRun && taskBulkOps.length > 0) {
            await Task.collection.bulkWrite(taskBulkOps);
        }
        console.log(
            `[migration] Step 2: ${isDryRun ? "Would update" : "Updated"} ${summary.tasksStatusUpdated} tasks with new status/statusKind.`
        );

        /* 3. Task assignments: backfill assignedBy + drop old per-user fields */
        const allAssignments = await TaskAssignment.collection
            .find(
                {},
                {
                    projection: {
                        _id: 1,
                        task: 1,
                        project: 1,
                        assignedBy: 1,
                        status: 1,
                        progress: 1,
                        hoursSpent: 1,
                        remarks: 1,
                        completedAt: 1,
                        unassignedBy: 1,
                        unassignedAt: 1,
                    },
                }
            )
            .toArray();

        const assignmentBulkOps = [];
        for (const a of allAssignments) {
            const taskInfo = taskCreatorMap.get(String(a.task));
            const projectInfo = projectMap.get(String(a.project || taskInfo?.project));
            const fallbackActor = taskInfo?.createdBy || projectInfo?.createdBy || projectInfo?.manager || null;

            const setDoc = {};
            const unsetDoc = {};

            if (!a.assignedBy && fallbackActor) {
                setDoc.assignedBy = fallbackActor;
            }
            if (a.unassignedBy === undefined) setDoc.unassignedBy = null;
            if (a.unassignedAt === undefined) setDoc.unassignedAt = null;

            for (const legacyField of ["status", "progress", "hoursSpent", "remarks", "completedAt"]) {
                if (Object.prototype.hasOwnProperty.call(a, legacyField)) {
                    unsetDoc[legacyField] = "";
                }
            }

            if (Object.keys(setDoc).length > 0 || Object.keys(unsetDoc).length > 0) {
                summary.assignmentsUpdated += 1;
                const update = {};
                if (Object.keys(setDoc).length > 0) update.$set = setDoc;
                if (Object.keys(unsetDoc).length > 0) update.$unset = unsetDoc;
                assignmentBulkOps.push({
                    updateOne: {
                        filter: { _id: a._id },
                        update,
                    },
                });
            }
        }

        if (!isDryRun && assignmentBulkOps.length > 0) {
            await TaskAssignment.collection.bulkWrite(assignmentBulkOps);
        }
        console.log(
            `[migration] Step 3: ${isDryRun ? "Would update" : "Updated"} ${summary.assignmentsUpdated} task assignment records.`
        );

        /* 4 & 5. Report tasks with assignmentType: "all" and remove assignmentType from all tasks */
        const allTypeCounts = new Map();
        for (const t of allTasks) {
            if (t.assignmentType === "all") {
                summary.assignmentTypeAllTasks += 1;
                const pid = String(t.project);
                allTypeCounts.set(pid, (allTypeCounts.get(pid) || 0) + 1);
            }
            if (Object.prototype.hasOwnProperty.call(t, "assignmentType")) {
                summary.tasksAssignmentTypeRemoved += 1;
            }
        }

        summary.assignmentTypeAllByProject = [...allTypeCounts.entries()].map(([pid, count]) => {
            const p = projectMap.get(pid);
            return {
                projectId: pid,
                code: p?.code || "UNKNOWN",
                name: p?.name || "Unknown Project",
                tasksConvertedToUnassigned: count,
            };
        });

        console.log(
            `[migration] Step 4: Found ${summary.assignmentTypeAllTasks} tasks with assignmentType:"all" across ${summary.assignmentTypeAllByProject.length} project(s) (converted to unassigned):`
        );
        if (summary.assignmentTypeAllByProject.length > 0) {
            console.table(summary.assignmentTypeAllByProject);
        }

        if (!isDryRun && summary.tasksAssignmentTypeRemoved > 0) {
            await Task.collection.updateMany(
                { assignmentType: { $exists: true } },
                { $unset: { assignmentType: "" } }
            );
        }
        console.log(
            `[migration] Step 5: ${isDryRun ? "Would remove" : "Removed"} assignmentType from ${summary.tasksAssignmentTypeRemoved} tasks.`
        );

        /* 6. Sync indexes on changed/new models */
        if (!isDryRun) {
            await Promise.all([
                Task.syncIndexes(),
                TaskAssignment.syncIndexes(),
                ProjectStatus.syncIndexes(),
                Activity.syncIndexes(),
            ]);
            summary.indexesSynced = true;
            console.log("[migration] Step 6: Synced indexes on Task, TaskAssignment, ProjectStatus, Activity.");
        } else {
            console.log("[migration] Step 6: Skipped syncIndexes in --dry-run mode.");
        }

        console.log("\n[migration] Summary:");
        console.log(JSON.stringify(summary, null, 2));
    } finally {
        await mongoose.disconnect();
    }
};

runMigration().catch((err) => {
    console.error("[migration] Failed:", err);
    process.exit(1);
});
