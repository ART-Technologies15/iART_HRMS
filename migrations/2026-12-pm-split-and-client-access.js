import dotenv from "dotenv";
import mongoose from "mongoose";
import ClientAddressBook from "../models/ClientAddressBook.js";
import Project from "../models/project-management/Project.js";
import Task from "../models/project-management/Task.js";
import TaskAssignment from "../models/project-management/Taskassignment.js";
import TaskComment from "../models/project-management/Taskcomment.js";
import ProjectFile from "../models/project-management/ProjectFile.js";
import ProjectNote from "../models/project-management/ProjectNote.js";
import Activity from "../models/project-management/Activity.js";

dotenv.config();

const isDryRun = process.argv.includes("--dry-run");

const runMigration = async () => {
    const uri = process.env.DB_URI || "mongodb://localhost:27017/attendacePortal";
    console.log(`[migration] Connecting to MongoDB (dryRun=${isDryRun})...`);
    await mongoose.connect(uri, { autoIndex: false });

    const summary = {
        dryRun: isDryRun,
        clientsUpdated: 0,
        duplicateClientEmails: [],
        projectsUpdated: 0,
        tasksUpdated: 0,
        assignmentsUpdated: 0,
        commentsUpdated: 0,
        filesUpdated: 0,
        notesUpdated: 0,
        activitiesUpdated: 0,
        indexesSynced: false,
    };

    try {
        // 1. Audit duplicate non-empty client emails (for partial unique index safety)
        const dupEmails = await ClientAddressBook.collection
            .aggregate([
                { $match: { email: { $type: "string", $gt: "" } } },
                { $group: { _id: { $toLower: "$email" }, count: { $sum: 1 }, ids: { $push: "$_id" } } },
                { $match: { count: { $gt: 1 } } },
            ])
            .toArray();
        summary.duplicateClientEmails = dupEmails.map((d) => ({
            email: d._id,
            count: d.count,
        }));
        if (dupEmails.length > 0) {
            console.warn(
                `[migration] Warning: Found ${dupEmails.length} duplicate non-empty email(s) in ClientAddressBook. ` +
                    `Only clients WITH passwordHash are covered by unique_client_login_email.`
            );
        }

        // 2. Backfill ClientAddressBook defaults
        const clientFilter = {
            $or: [{ isActive: { $exists: false } }, { isDeleted: { $exists: false } }],
        };
        summary.clientsUpdated = await ClientAddressBook.collection.countDocuments(clientFilter);
        if (!isDryRun && summary.clientsUpdated > 0) {
            await ClientAddressBook.collection.updateMany(
                { isActive: { $exists: false } },
                { $set: { isActive: true, mustChangePassword: false, passwordChangedAt: null } }
            );
            await ClientAddressBook.collection.updateMany(
                { isDeleted: { $exists: false } },
                { $set: { isDeleted: false, deletedAt: null, deletedBy: null } }
            );
        }

        // 3. Backfill Project.client = null where missing
        const projectFilter = { client: { $exists: false } };
        summary.projectsUpdated = await Project.collection.countDocuments(projectFilter);
        if (!isDryRun && summary.projectsUpdated > 0) {
            await Project.collection.updateMany(projectFilter, { $set: { client: null } });
        }

        // 4. Backfill visibility="internal" and actorType="staff" across PM collections
        const taskFilter = {
            $or: [
                { visibility: { $exists: false } },
                { createdByType: { $exists: false } },
                { createdByClient: { $exists: false } },
            ],
        };
        summary.tasksUpdated = await Task.collection.countDocuments(taskFilter);
        if (!isDryRun && summary.tasksUpdated > 0) {
            await Task.collection.updateMany(
                { visibility: { $exists: false } },
                { $set: { visibility: "internal" } }
            );
            await Task.collection.updateMany(
                { createdByType: { $exists: false } },
                { $set: { createdByType: "staff", createdByClient: null } }
            );
        }

        const assignmentFilter = { assignedByType: { $exists: false } };
        summary.assignmentsUpdated = await TaskAssignment.collection.countDocuments(assignmentFilter);
        if (!isDryRun && summary.assignmentsUpdated > 0) {
            await TaskAssignment.collection.updateMany(assignmentFilter, {
                $set: { assignedByType: "staff", assignedByClient: null },
            });
        }

        const commentFilter = {
            $or: [{ visibility: { $exists: false } }, { authorType: { $exists: false } }],
        };
        summary.commentsUpdated = await TaskComment.collection.countDocuments(commentFilter);
        if (!isDryRun && summary.commentsUpdated > 0) {
            await TaskComment.collection.updateMany(
                { visibility: { $exists: false } },
                { $set: { visibility: "internal" } }
            );
            await TaskComment.collection.updateMany(
                { authorType: { $exists: false } },
                { $set: { authorType: "staff", client: null } }
            );
        }

        const fileFilter = {
            $or: [{ visibility: { $exists: false } }, { uploadedByType: { $exists: false } }],
        };
        summary.filesUpdated = await ProjectFile.collection.countDocuments(fileFilter);
        if (!isDryRun && summary.filesUpdated > 0) {
            await ProjectFile.collection.updateMany(
                { visibility: { $exists: false } },
                { $set: { visibility: "internal" } }
            );
            await ProjectFile.collection.updateMany(
                { uploadedByType: { $exists: false } },
                { $set: { uploadedByType: "staff", uploadedByClient: null } }
            );
        }

        const noteFilter = { visibility: { $exists: false } };
        summary.notesUpdated = await ProjectNote.collection.countDocuments(noteFilter);
        if (!isDryRun && summary.notesUpdated > 0) {
            await ProjectNote.collection.updateMany(noteFilter, { $set: { visibility: "internal" } });
        }

        const activityFilter = { actorType: { $exists: false } };
        summary.activitiesUpdated = await Activity.collection.countDocuments(activityFilter);
        if (!isDryRun && summary.activitiesUpdated > 0) {
            await Activity.collection.updateMany(activityFilter, {
                $set: { actorType: "staff", actorClient: null },
            });
        }

        // 5. Sync indexes (production runs with autoIndex: false)
        if (!isDryRun) {
            await Promise.all([
                ClientAddressBook.syncIndexes(),
                Project.syncIndexes(),
                Task.syncIndexes(),
                TaskComment.syncIndexes(),
                ProjectFile.syncIndexes(),
                ProjectNote.syncIndexes(),
            ]);
            summary.indexesSynced = true;
            console.log("[migration] Synced indexes on ClientAddressBook, Project, Task, TaskComment, ProjectFile, ProjectNote.");
        } else {
            console.log("[migration] Skipped syncIndexes in --dry-run mode.");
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
