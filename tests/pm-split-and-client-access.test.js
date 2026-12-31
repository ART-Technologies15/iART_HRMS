import { describe, it, mock, afterEach, beforeEach } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import mongoose from "mongoose";
import jwt from "jsonwebtoken";
import bcrypt from "bcryptjs";

import User from "../models/Users.js";
import ClientAddressBook from "../models/ClientAddressBook.js";
import Project from "../models/project-management/Project.js";
import ProjectStatus from "../models/project-management/ProjectStatus.js";
import Task from "../models/project-management/Task.js";
import TaskComment from "../models/project-management/Taskcomment.js";
import ProjectMember from "../models/project-management/Projectmember.js";
import ProjectFile from "../models/project-management/ProjectFile.js";
import ProjectNote from "../models/project-management/ProjectNote.js";
import Activity from "../models/project-management/Activity.js";

import {
    ACTOR_TYPES,
    TOKEN_AUDIENCE,
    issueClientToken,
    issueStaffToken,
    verifyAccessToken,
    changeOwnClientPassword,
} from "../services/auth.service.js";
import { protect, protectAny, protectClient } from "../middleware/authMiddleware.js";
import {
    canCreateOrArchiveProject,
    canManageProject,
    canSeeVisibility,
    canViewProject,
    hasFullAccess,
} from "../policies/project-management/project.policy.js";
import {
    canAddComment,
    canAssignTask,
    canChangeTaskStatus,
    canDeleteComment,
    canDeleteTask,
    canEditTask,
    canViewTask,
} from "../policies/project-management/task.policy.js";
import * as clientService from "../services/hrms/clientAddressBook.service.js";
import * as projectSummaryService from "../services/project-management/projectSummary.service.js";
import * as projectService from "../services/project-management/project.service.js";
import { getEligibleUserIds } from "../services/project-management/projectAccess.service.js";

const OID = () => new mongoose.Types.ObjectId();

const createRes = () => ({
    statusCode: 200,
    body: null,
    headersSent: false,
    status(code) {
        this.statusCode = code;
        return this;
    },
    json(payload) {
        this.body = payload;
        this.headersSent = true;
        return this;
    },
});

const chainable = (val) => {
    const obj = {
        select() { return obj; },
        populate() { return obj; },
        sort() { return obj; },
        skip() { return obj; },
        limit() { return obj; },
        lean() { return Promise.resolve(val); },
        then(resolve, reject) { return Promise.resolve(val).then(resolve, reject); },
    };
    return obj;
};

beforeEach(() => {
    process.env.SECRET_KEY = "test-secret-key-for-split-verification";
    delete process.env.ALLOW_LEGACY_STAFF_TOKENS;
});

afterEach(() => {
    mock.restoreAll();
});

describe("Architecture boundary rules (no cross-imports)", () => {
    const walkJs = (dir) => {
        if (!fs.existsSync(dir)) return [];
        const out = [];
        for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
            if (entry.name === "node_modules" || entry.name === ".git") continue;
            const full = path.join(dir, entry.name);
            if (entry.isDirectory()) out.push(...walkJs(full));
            else if (entry.name.endsWith(".js")) out.push(full);
        }
        return out;
    };

    const getImports = (absFile) => {
        const src = fs.readFileSync(absFile, "utf8");
        const dir = path.dirname(absFile);
        const matches = [...src.matchAll(/(?:\bfrom\s+["']|\bimport\(\s*["'])(\.[^"']+)["']/g)];
        return matches.map((m) =>
            path.relative(process.cwd(), path.resolve(dir, m[1])).split(path.sep).join("/")
        );
    };

    const isHrms = (p) => /(?:^|\/)hrms\//.test(p);
    const isPm = (p) => /(?:^|\/)project-management\//.test(p);

    it("hrms files never import from project-management, and vice versa", () => {
        const all = walkJs(process.cwd()).filter((f) => {
            const rel = path.relative(process.cwd(), f).split(path.sep).join("/");
            return (
                !rel.startsWith("tests/") &&
                !rel.startsWith("migrations/") &&
                !["index.js", "attendence.js", "updateAttendence.js", "migrateS3Urls.js"].includes(rel)
            );
        });

        const violations = [];
        for (const file of all) {
            const rel = path.relative(process.cwd(), file).split(path.sep).join("/");
            for (const target of getImports(file)) {
                if (isHrms(rel) && isPm(target)) {
                    violations.push(`HRMS -> PM: ${rel} imports ${target}`);
                }
                if (isPm(rel) && isHrms(target)) {
                    violations.push(`PM -> HRMS: ${rel} imports ${target}`);
                }
                if (!isHrms(rel) && !isPm(rel) && rel !== "index.js" && (isHrms(target) || isPm(target))) {
                    violations.push(`COMMON -> SUBMODULE: ${rel} imports ${target}`);
                }
            }
        }
        assert.deepEqual(violations, []);
    });
});

describe("JWT audience separation & active-account enforcement", () => {
    it("issues distinct aud claims for staff and client tokens", () => {
        const uid = OID();
        const cid = OID();
        const staffToken = issueStaffToken(uid);
        const clientToken = issueClientToken(cid);

        const s = verifyAccessToken(staffToken);
        assert.equal(s.audience, TOKEN_AUDIENCE.STAFF);
        assert.equal(s.decoded.id, String(uid));

        const c = verifyAccessToken(clientToken);
        assert.equal(c.audience, TOKEN_AUDIENCE.CLIENT);
        assert.equal(c.decoded.id, String(cid));
    });

    it("rejects tokens without aud unless ALLOW_LEGACY_STAFF_TOKENS=true", () => {
        const legacy = jwt.sign({ id: String(OID()) }, process.env.SECRET_KEY);
        assert.throws(() => verifyAccessToken(legacy));

        process.env.ALLOW_LEGACY_STAFF_TOKENS = "true";
        const verified = verifyAccessToken(legacy);
        assert.equal(verified.audience, TOKEN_AUDIENCE.STAFF);
    });

    it("protect() rejects client tokens with 403", async () => {
        const clientToken = issueClientToken(OID());
        const req = { headers: { authorization: `Bearer ${clientToken}` } };
        const res = createRes();
        let nextCalled = false;
        await protect(req, res, () => { nextCalled = true; });
        assert.equal(nextCalled, false);
        assert.equal(res.statusCode, 403);
        assert.equal(res.body.message, "Client tokens cannot access this resource.");
    });

    it("protect() blocks deactivated staff immediately with 403", async () => {
        const uid = OID();
        const staffToken = issueStaffToken(uid);
        mock.method(User, "findById", () => chainable({ _id: uid, role: "employee", isActive: false }));

        const req = { headers: { authorization: `Bearer ${staffToken}` } };
        const res = createRes();
        let nextCalled = false;
        await protect(req, res, () => { nextCalled = true; });
        assert.equal(nextCalled, false);
        assert.equal(res.statusCode, 403);
    });

    it("protectClient() rejects staff tokens with 403 and accepts active client", async () => {
        const staffToken = issueStaffToken(OID());
        const res1 = createRes();
        let next1 = false;
        await protectClient({ headers: { authorization: `Bearer ${staffToken}` } }, res1, () => { next1 = true; });
        assert.equal(next1, false);
        assert.equal(res1.statusCode, 403);

        const cid = OID();
        const clientToken = issueClientToken(cid);
        mock.method(ClientAddressBook, "findById", () => chainable({ _id: cid, isActive: true, email: "c@x.com" }));
        const req2 = { headers: { authorization: `Bearer ${clientToken}` } };
        const res2 = createRes();
        let next2 = false;
        await protectClient(req2, res2, () => { next2 = true; });
        assert.equal(next2, true);
        assert.equal(req2.actorType, ACTOR_TYPES.CLIENT);
    });

    it("protectAny() attaches req.actor and req.actorType for both staff and clients", async () => {
        const cid = OID();
        mock.method(ClientAddressBook, "findById", () => chainable({ _id: cid, isActive: true }));
        const req = { headers: { authorization: `Bearer ${issueClientToken(cid)}` } };
        const res = createRes();
        let called = false;
        await protectAny(req, res, () => { called = true; });
        assert.equal(called, true);
        assert.equal(req.actorType, "client");
        assert.equal(String(req.client._id), String(cid));
    });
});

describe("ClientAddressBook password & schema safety", () => {
    it("hides passwordHash via select:false and toJSON/toObject transforms", () => {
        const hashPath = ClientAddressBook.schema.path("passwordHash");
        assert.equal(hashPath.options.select, false);

        const doc = new ClientAddressBook({
            name: "Acme",
            email: "acme@example.com",
            passwordHash: "$2a$10$secret",
            createdBy: OID(),
        });
        assert.equal("passwordHash" in doc.toJSON(), false);
        assert.equal("passwordHash" in doc.toObject(), false);
    });

    it("defines partial unique index unique_client_login_email", () => {
        const indexes = ClientAddressBook.schema.indexes();
        const loginIdx = indexes.find(([, opts]) => opts?.name === "unique_client_login_email");
        assert.ok(loginIdx, "unique_client_login_email index must be defined");
        assert.equal(loginIdx[1].unique, true);
        assert.deepEqual(loginIdx[1].partialFilterExpression, {
            passwordHash: { $type: "string" },
            email: { $gt: "" },
        });
    });

    it("blocks password updates through general updateClientAddress API", async () => {
        await assert.rejects(
            () => clientService.updateClientAddress(String(OID()), { password: "newpassword" }),
            (err) => err.statusCode === 400
        );
    });

    it("allows client to change own password and clears mustChangePassword", async () => {
        const cid = OID();
        const oldHash = await bcrypt.hash("oldPass123", 4);
        let savedUpdate = null;

        mock.method(ClientAddressBook, "findById", () =>
            chainable({ _id: cid, isActive: true, passwordHash: oldHash })
        );
        mock.method(ClientAddressBook, "findByIdAndUpdate", (_id, update) => {
            savedUpdate = update;
            return chainable({ _id: cid, mustChangePassword: false });
        });

        await changeOwnClientPassword(cid, {
            currentPassword: "oldPass123",
            newPassword: "newPass456",
        });

        assert.equal(savedUpdate.$set.mustChangePassword, false);
        assert.equal(await bcrypt.compare("newPass456", savedUpdate.$set.passwordHash), true);
    });

    it("soft-deletes clients, returns deleted record, keeps them visible in list, and blocks auth/status", async () => {
        const cid = OID();
        const adminId = OID();
        let capturedUpdate = null;

        mock.method(ClientAddressBook, "findById", () =>
            chainable({ _id: cid, name: "Acme", isActive: true, isDeleted: false })
        );
        mock.method(ClientAddressBook, "findByIdAndUpdate", (_id, update) => {
            capturedUpdate = update;
            return chainable({
                _id: cid,
                name: "Acme",
                isActive: false,
                isDeleted: true,
                deletedAt: update.$set.deletedAt,
                deletedBy: adminId,
            });
        });

        const deleted = await clientService.deleteClientAddress(String(cid), { deletedBy: adminId });
        assert.equal(capturedUpdate.$set.isDeleted, true);
        assert.equal(capturedUpdate.$set.isActive, false);
        assert.equal(String(capturedUpdate.$set.deletedBy), String(adminId));
        assert.equal(deleted.isDeleted, true);
        assert.equal(deleted.isActive, false);

        // List query does NOT exclude deleted clients by default
        let listFilter = null;
        mock.method(ClientAddressBook, "find", (filter) => {
            listFilter = filter;
            return chainable([deleted]);
        });
        mock.method(ClientAddressBook, "countDocuments", async () => 1);
        const list = await clientService.getClientAddresses({});
        assert.deepEqual(listFilter, {});
        assert.equal(list.clients[0].isDeleted, true);

        // Deleted client cannot be reactivated via toggleClientStatus
        mock.method(ClientAddressBook, "findById", () =>
            chainable({ _id: cid, isActive: false, isDeleted: true })
        );
        await assert.rejects(
            () => clientService.toggleClientStatus(String(cid), true),
            (err) => err.statusCode === 400
        );

        // Existing token for a deleted client is rejected immediately with 403
        const req = { headers: { authorization: `Bearer ${issueClientToken(cid)}` } };
        const res = createRes();
        let nextCalled = false;
        await protectClient(req, res, () => { nextCalled = true; });
        assert.equal(nextCalled, false);
        assert.equal(res.statusCode, 403);
    });
});

describe("Client project access & visibility policies", () => {
    it("isolates clients to their own projects and client-visible items only", () => {
        const clientA = { _id: OID(), actorType: "client" };
        const clientB = { _id: OID(), actorType: "client" };
        const projA = { _id: OID(), client: clientA._id, assignmentType: "specific" };
        const projInternal = { _id: OID(), client: null, assignmentType: "all" };

        assert.equal(hasFullAccess(clientA), false);
        assert.equal(canManageProject(clientA, projA, null), false);
        assert.equal(canCreateOrArchiveProject(clientA), false);

        assert.equal(canViewProject(clientA, projA, null), true);
        assert.equal(canViewProject(clientB, projA, null), false);
        assert.equal(canViewProject(clientA, projInternal, null), false);

        const internalTask = { _id: OID(), visibility: "internal", createdByType: "staff", createdBy: OID() };
        const clientTask = { _id: OID(), visibility: "client", createdByType: "client", createdByClient: clientA._id };

        assert.equal(canSeeVisibility(clientA, "internal"), false);
        assert.equal(canSeeVisibility(clientA, "client"), true);
        assert.equal(canViewTask(clientA, projA, null, internalTask), false);
        assert.equal(canViewTask(clientA, projA, null, clientTask), true);
        assert.equal(canAddComment(clientA, projA, null, internalTask), false);
        assert.equal(canAddComment(clientA, projA, null, clientTask), true);
        assert.equal(canAssignTask(clientA, projA, null, internalTask), false);
        assert.equal(canAssignTask(clientA, projA, null, clientTask), true);
        assert.equal(canDeleteTask(clientA, projA, null, clientTask), false);
        assert.equal(canEditTask(clientA, projA, null, internalTask), false);
        assert.equal(canChangeTaskStatus(clientA, projA, null, clientTask), true);
        assert.equal(
            canDeleteComment(clientA, projA, null, { authorType: "staff", user: OID() }),
            false
        );
        assert.equal(
            canDeleteComment(clientA, projA, null, { authorType: "client", client: clientA._id }),
            true
        );
    });

    it("lets clients assign tasks to active project members AND active admins", async () => {
        const memberId = String(OID());
        const adminId = String(OID());
        const outsiderId = String(OID());
        const project = { _id: OID(), assignmentType: "specific", manager: null };

        mock.method(ProjectMember, "find", () =>
            chainable([{ user: new mongoose.Types.ObjectId(memberId) }])
        );
        mock.method(User, "find", () =>
            chainable([{ _id: new mongoose.Types.ObjectId(adminId) }])
        );

        const eligible = await getEligibleUserIds(project, [memberId, adminId, outsiderId], {
            includeAdmins: true,
        });
        assert.deepEqual(eligible, [memberId, adminId]);
    });

    it("defaults visibility='internal' and supports client actor refs on PM schemas", () => {
        const tid = OID();
        const pid = OID();
        const cid = OID();

        const task = new Task({
            project: pid,
            title: "Client task",
            createdByType: "client",
            createdByClient: cid,
        });
        assert.equal(task.visibility, "internal");
        assert.equal(task.validateSync(), undefined);

        const comment = new TaskComment({
            task: tid,
            project: pid,
            authorType: "client",
            client: cid,
            message: "Looks good!",
        });
        assert.equal(comment.visibility, "internal");
        assert.equal(comment.validateSync(), undefined);

        const file = new ProjectFile({
            project: pid,
            type: "link",
            name: "Design",
            url: "https://example.com",
            uploadedByType: "client",
            uploadedByClient: cid,
        });
        assert.equal(file.visibility, "internal");
        assert.equal(file.validateSync(), undefined);

        const note = new ProjectNote({
            project: pid,
            user: OID(),
            content: "Private note",
        });
        assert.equal(note.visibility, "internal");

        const activity = new Activity({
            project: pid,
            task: tid,
            entityType: "task",
            entityId: tid,
            action: "TASK_CREATED",
            actorType: "client",
            actorClient: cid,
        });
        assert.equal(activity.validateSync(), undefined);
    });
});

describe("Read-only Project Summary API", () => {
    it("returns project count, status breakdown, and task progress for Admin/HR", async () => {
        const p1 = OID();
        const p2 = OID();
        mock.method(Project, "find", () =>
            chainable([
                { _id: p1, name: "Alpha", code: "PRJ-1", status: "active", priority: "high" },
                { _id: p2, name: "Beta", code: "PRJ-2", status: "completed", priority: "low" },
            ])
        );
        mock.method(Task, "aggregate", async () => [
            { _id: p1, total: 4, done: 3, cancelled: 0 },
        ]);

        const summary = await projectSummaryService.getProjectSummary({ _id: OID(), role: "admin" });
        assert.equal(summary.totalProjects, 2);
        assert.equal(summary.countsByStatus.active, 1);
        assert.equal(summary.countsByStatus.completed, 1);
        assert.equal(summary.projects[0].progress, 75);
        assert.equal(summary.projects[1].progress, 0);
    });

    it("blocks clients and regular employees from reading project summary", async () => {
        await assert.rejects(
            () => projectSummaryService.getProjectSummary({ _id: OID(), actorType: "client" }),
            (err) => err.statusCode === 403
        );
        await assert.rejects(
            () => projectSummaryService.getProjectSummary({ _id: OID(), role: "employee" }),
            (err) => err.statusCode === 403
        );
    });
});

describe("Auto-generated sequential project codes", () => {
    it("starts at IART-PROJ-1 and increments from highest existing (including archived)", async () => {
        let capturedPipeline = null;
        mock.method(Project, "aggregate", async (pipeline) => {
            capturedPipeline = pipeline;
            return [];
        });
        assert.equal(await projectService.generateNextProjectCode(), "IART-PROJ-1");
        assert.equal(
            "isArchived" in (capturedPipeline[0]?.$match || {}),
            false,
            "Must include soft-deleted (isArchived: true) projects"
        );

        mock.method(Project, "aggregate", async () => [{ codeNumber: 9 }]);
        assert.equal(await projectService.generateNextProjectCode(), "IART-PROJ-10");
    });

    it("ignores frontend code and retries on duplicate code race during createProject", async () => {
        let aggCalls = 0;
        mock.method(Project, "aggregate", async () => {
            aggCalls += 1;
            return [{ codeNumber: aggCalls }]; // 1 -> IART-PROJ-2, then 2 -> IART-PROJ-3
        });

        const seenCodes = [];
        mock.method(Project, "create", async (doc) => {
            seenCodes.push(doc.code);
            if (seenCodes.length === 1) {
                const err = new Error("E11000 duplicate key error on code");
                err.code = 11000;
                err.keyPattern = { code: 1 };
                throw err;
            }
            return { _id: OID(), ...doc };
        });
        mock.method(ProjectStatus, "insertMany", async () => []);

        const created = await projectService.createProject(
            { _id: OID(), role: "admin" },
            { name: "Next Project", code: "CUSTOM-SHOULD-BE-IGNORED", assignmentType: "all" }
        );
        assert.deepEqual(seenCodes, ["IART-PROJ-2", "IART-PROJ-3"]);
        assert.equal(created.code, "IART-PROJ-3");
    });
});
