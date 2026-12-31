import { describe, it, mock, afterEach } from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";

import User from "../models/Users.js";
import Leave from "../models/hrms/Leaves.js";
import LeaveBalance from "../models/hrms/LeaveBalance.js";
import CalendarDay from "../models/hrms/Calendar.js";
import Notification from "../models/hrms/Notification.js";
import ClientAddressBook from "../models/ClientAddressBook.js";
import Feedback from "../models/hrms/Feedback.js";
import AssetInventory from "../models/hrms/AssetInventory.js";
import AssetAssignment from "../models/hrms/AssetAssignment.js";
import Todo from "../models/hrms/Todo.js";
import Attendance from "../models/hrms/Attendance.js";
import Regularization from "../models/hrms/Regularization.js";
import ClientInvoice from "../models/hrms/ClientInvoice.js";
import Letter from "../models/hrms/Letter.js";

import * as mailController from "../controller/hrms/MailController.js";
import * as calendarController from "../controller/hrms/CalendarController.js";
import * as notificationController from "../controller/hrms/notificationController.js";
import * as clientAddressBookController from "../controller/hrms/clientAddressBook.controller.js";
import * as feedbackController from "../controller/hrms/feedback.controller.js";
import * as leaveController from "../controller/hrms/LeaveController.js";
import * as assetsController from "../controller/hrms/assestsController.js";
import * as todoController from "../controller/hrms/todo.controller.js";
import * as attendanceController from "../controller/hrms/attendanceController.js";
import * as authController from "../controller/hrms/authController.js";

import mailRoutes from "../routes/hrms/mailRoutes.js";
import calendarRoutes from "../routes/hrms/calendarRoutes.js";
import notificationRoutes from "../routes/hrms/notificationRoutes.js";
import clientAddressBookRoutes from "../routes/hrms/clientAddressBook.routes.js";
import leaveRoutes from "../routes/hrms/leaveRoutes.js";
import todoRoutes from "../routes/hrms/todo.routes.js";
import attendanceRoutes from "../routes/hrms/attendanceRoutes.js";
import authRoutes from "../routes/hrms/authRoutes.js";

const OID = () => new mongoose.Types.ObjectId();

const createRes = () => {
    const res = {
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
    };
    return res;
};

const chainable = (value) => {
    const obj = {
        select() { return obj; },
        populate() { return obj; },
        sort() { return obj; },
        skip() { return obj; },
        limit() { return obj; },
        lean() { return Promise.resolve(value); },
        then(resolve, reject) { return Promise.resolve(value).then(resolve, reject); },
    };
    return obj;
};

// Execute an Express route stack (after skipping `protect`) against mock req/res
const invokeRouteGuard = async (router, method, path, req) => {
    const layer = router.stack.find(
        (l) => l.route && l.route.path === path && l.route.methods[method.toLowerCase()]
    );
    assert.ok(layer, `Route ${method} ${path} not found`);

    // Router-level middleware (e.g. clientAddressBook authorizeRoles)
    const routerGuards = router.stack
        .filter((l) => !l.route && l.name !== "protect" && l.name !== "<anonymous>")
        .map((l) => l.handle);
    const allHandles = [...routerGuards, ...layer.route.stack.map((s) => s.handle)];

    const res = createRes();
    for (const fn of allHandles) {
        if (res.headersSent) break;
        if (fn.name === "protect" || fn.name === "protectAdminHr" || fn.name === "mailLimiter") {
            continue;
        }
        let nextCalled = false;
        await fn(req, res, () => {
            nextCalled = true;
        });
        if (!nextCalled) break;
    }
    return res;
};

afterEach(() => {
    mock.restoreAll();
});

describe("RBAC route guard parity (exact 403 status codes & messages)", () => {
    const cases = [
        [mailRoutes, "POST", "/broadcast", "hr", 403, "Only admin can broadcast emails"],
        [calendarRoutes, "POST", "/", "hr", 403, "Access denied. Admins only."],
        [calendarRoutes, "DELETE", "/:id", "employee", 403, "Access denied. Admins only."],
        [calendarRoutes, "POST", "/generate-weekends", "hr", 403, "Access denied. Admins only."],
        [notificationRoutes, "POST", "/", "hr", 403, "Only admin can create notifications."],
        [notificationRoutes, "PUT", "/:id", "employee", 403, "Only admin can update notifications."],
        [notificationRoutes, "GET", "/", "hr", 403, "Only admin can view notifications."],
        [notificationRoutes, "PATCH", "/:id/status", "hr", 403, "Only admin can update notifications."],
        [notificationRoutes, "DELETE", "/:id", "hr", 403, "Only admin can delete notifications."],
        [leaveRoutes, "GET", "/admin", "hr", 403, "Only admins can view all leave records."],
        [todoRoutes, "GET", "/user/:userId", "hr", 403, "Only Admin can view another user's tasks"],
        [attendanceRoutes, "PUT", "/update-attendance/", "employee", 403, "Only Admin and HR can update attendance records."],
        [attendanceRoutes, "POST", "/auto-absent-leave", "hr", 403, "Only admins can run auto-absent processing."],
        [attendanceRoutes, "GET", "/admin/date/:date", "hr", 403, "Only admins can view attendance by date."],
        [attendanceRoutes, "GET", "/colleagues/:date", "admin", 403, "This API is only available to non-admin users."],
        [attendanceRoutes, "GET", "/admin/monthly", "hr", 403, "Only admins can view monthly attendance."],
        [attendanceRoutes, "PUT", "/regularization/:regularizationId/review", "employee", 403, "Only Admins and HR can review regularization requests."],
        [attendanceRoutes, "GET", "/regularization", "employee", 403, "You are not authorized to view regularization requests."],
        [authRoutes, "POST", "/register", "employee", 403, "Access denied. Only Admin and HR can register users."],
        [authRoutes, "DELETE", "/:id", "hr", 403, "Access denied. Admins only."],
        [authRoutes, "PATCH", "/users/:userId/status", "hr", 403, "Only admins can update user status"],
        [authRoutes, "GET", "/getPendingVerificationRequests", "employee", 403, "Access denied."],
        [authRoutes, "PATCH", "/actionPendingVerification/:id", "employee", 403, "Only Admin and HR can review verification submissions"],
        [authRoutes, "PATCH", "/actionPendingVerification/:id/review-all", "employee", 403, "Only Admin and HR can review verification submissions"],
        [authRoutes, "GET", "/website-contacts", "hr", 403, "Access denied. Only Admin can view website contacts."],
        [authRoutes, "GET", "/website-training", "employee", 403, "Access denied. Only Admin and HR can view training enquiries."],
        [authRoutes, "POST", "/career-posts", "employee", 403, "Access denied. Only Admin and HR can create career posts."],
        [authRoutes, "PUT", "/career-post/:id", "employee", 403, "Access denied. Only Admin and HR can update career posts."],
        [authRoutes, "PUT", "/career-post/:id/close", "employee", 403, "Access denied."],
        [authRoutes, "GET", "/career-posts", "employee", 403, "Access denied. Only Admin and HR can view career posts."],
        [authRoutes, "POST", "/client-invoice", "hr", 403, "Access denied. Admins only."],
        [authRoutes, "GET", "/client-invoice/next-number", "hr", 403, "Access denied. Admins only."],
    ];

    for (const [router, method, routePath, role, expectedStatus, expectedMsg] of cases) {
        it(`${method} ${routePath} blocks role="${role}" with ${expectedStatus} "${expectedMsg}"`, async () => {
            const req = {
                user: { _id: OID(), id: String(OID()), role, isActive: true },
                params: {},
                query: {},
                body: {},
            };
            const res = await invokeRouteGuard(router, method, routePath, req);
            assert.equal(res.statusCode, expectedStatus);
            assert.equal(res.body.success, false);
            assert.equal(res.body.message, expectedMsg);
        });
    }

    it("clientAddressBook router-level middleware blocks HR with exact 403 message", async () => {
        const mwLayer = clientAddressBookRoutes.stack.find(
            (l) => !l.route && l.handle !== undefined && l.name !== "protect"
        );
        const res = createRes();
        let nextCalled = false;
        mwLayer.handle({ user: { role: "hr" } }, res, () => {
            nextCalled = true;
        });
        assert.equal(nextCalled, false);
        assert.equal(res.statusCode, 403);
        assert.equal(res.body.message, "Only Admin can access the Client Address Book");
    });
});

describe("Response shape & business-logic parity (mocked Mongoose)", () => {
    it("calendar: saves and lists months with exact { success, message, data }", async () => {
        const saved = { _id: OID(), month: 5, year: 2026, nonWorkingDays: [{ day: 1, reason: "Holiday" }] };
        mock.method(CalendarDay, "findOneAndUpdate", async () => saved);
        const res = createRes();
        await calendarController.addOrUpdateCalendarMonth(
            { body: { month: 5, year: 2026, nonWorkingDays: [{ day: 1, reason: " Holiday " }, { bad: true }] } },
            res
        );
        assert.equal(res.statusCode, 200);
        assert.deepEqual(Object.keys(res.body), ["success", "message", "data"]);
        assert.equal(res.body.message, "Calendar month saved successfully");

        mock.method(CalendarDay, "find", () => chainable([saved]));
        const listRes = createRes();
        await calendarController.getCalendarMonths({ query: { year: 2026 } }, listRes);
        assert.equal(listRes.statusCode, 200);
        assert.equal(listRes.body.data.length, 1);
    });

    it("notifications: preserves flat { notifications, pagination } & birthday response keys", async () => {
        const doc = { _id: OID(), title: "Test", body: "Msg" };
        mock.method(Notification, "find", () => chainable([doc]));
        mock.method(Notification, "countDocuments", async () => 1);
        const listRes = createRes();
        await notificationController.getAllNotifications({ query: { page: 1, limit: 10, search: "t(e)st" } }, listRes);
        assert.equal(listRes.statusCode, 200);
        assert.deepEqual(Object.keys(listRes.body), ["success", "message", "notifications", "pagination"]);
        assert.equal(typeof listRes.body.notifications[0]._id, "string");

        mock.method(User, "aggregate", async () => [{ _id: OID(), name: "A" }]);
        const activeRes = createRes();
        await notificationController.getActiveNotifications({}, activeRes);
        assert.equal(activeRes.statusCode, 200);
        assert.deepEqual(Object.keys(activeRes.body), [
            "success",
            "count",
            "notifications",
            "birthdayCount",
            "birthdays",
        ]);
        assert.equal(activeRes.body.birthdayCount, 1);
    });

    it("clientAddressBook: preserves { success, message, data: { clients, pagination{hasNextPage,hasPreviousPage} } }", async () => {
        mock.method(ClientAddressBook, "find", () => chainable([{ _id: OID(), name: "Acme" }]));
        mock.method(ClientAddressBook, "countDocuments", async () => 25);
        const res = createRes();
        await clientAddressBookController.getClientAddresses({ query: { page: 2, limit: 10, search: "ac" } }, res);
        assert.equal(res.statusCode, 200);
        assert.deepEqual(Object.keys(res.body.data.pagination), [
            "total",
            "page",
            "limit",
            "totalPages",
            "hasNextPage",
            "hasPreviousPage",
        ]);
        assert.equal(res.body.data.pagination.hasNextPage, true);
        assert.equal(res.body.data.pagination.hasPreviousPage, true);
    });

    it("feedback: never leaks employeeId and blocks self-reaction with 403", async () => {
        const now = new Date();
        mock.method(Feedback, "create", async (data) => ({
            _id: OID(),
            category: data.category || "general",
            message: data.message,
            employeeId: data.employeeId,
            isEdited: false,
            commentCount: 0,
            createdAt: now,
            reactions: [],
        }));
        const res = createRes();
        await feedbackController.createFeedback(
            { user: { employeeId: "IART001" }, body: { message: "Great team!" } },
            res
        );
        assert.equal(res.statusCode, 201);
        assert.equal("employeeId" in res.body.feedback, false);
        assert.equal(res.body.feedback.isMine, true);

        mock.method(Feedback, "exists", async () => true);
        const reactRes = createRes();
        await feedbackController.reactToFeedback(
            { user: { employeeId: "IART001" }, params: { id: String(OID()) }, body: { type: "like" } },
            reactRes
        );
        assert.equal(reactRes.statusCode, 403);
        assert.equal(reactRes.body.message, "You can't react to your own post");
    });

    it("leave: getLeavesForAdmin omits message key; updateLeaveStatus blocks admin cancel", async () => {
        mock.method(Leave, "find", () => chainable([]));
        const adminRes = createRes();
        await leaveController.getLeavesForAdmin({ query: {} }, adminRes);
        assert.equal(adminRes.statusCode, 200);
        assert.deepEqual(Object.keys(adminRes.body), ["success", "count", "leaves"]);

        const ownerId = OID();
        mock.method(Leave, "findById", async () => ({
            _id: OID(),
            userId: ownerId,
            status: "pending",
            save: async () => {},
        }));
        const cancelRes = createRes();
        await leaveController.updateLeaveStatus(
            { user: { _id: OID(), role: "admin" }, params: { leaveId: String(OID()) }, body: { action: "cancel" } },
            cancelRes
        );
        assert.equal(cancelRes.statusCode, 403);
        assert.equal(cancelRes.body.message, "Only the leave owner can cancel");
    });

    it("assets: preserves flat dashboard/assigned/employee response shapes and blocks deleting Assigned", async () => {
        mock.method(AssetInventory, "findById", async () => ({
            _id: OID(),
            status: "Assigned",
            isActive: true,
        }));
        const delRes = createRes();
        await assetsController.deleteAsset({ params: { id: String(OID()) } }, delRes);
        assert.equal(delRes.statusCode, 400);
        assert.equal(delRes.body.message, "Assigned asset cannot be deleted.");

        mock.method(AssetAssignment, "find", () => chainable([]));
        mock.method(AssetAssignment, "countDocuments", async () => 0);
        const listRes = createRes();
        await assetsController.getAssignedAssets({ query: {} }, listRes);
        assert.equal(listRes.statusCode, 200);
        assert.deepEqual(Object.keys(listRes.body), ["success", "assignments", "pagination"]);

        mock.method(AssetInventory, "countDocuments", async () => 3);
        const dashRes = createRes();
        await assetsController.getAssetDashboard({}, dashRes);
        assert.equal(dashRes.statusCode, 200);
        assert.deepEqual(Object.keys(dashRes.body), ["success", "dashboard"]);
        assert.equal(dashRes.body.dashboard.totalAssets, 3);
    });

    it("todo: fixed reassignment bug now returns 403 TASK_REASSIGN_DENIED cleanly instead of crashing", async () => {
        const creatorId = OID();
        const oldAssignee = OID();
        const newAssignee = OID();
        mock.method(Todo, "findById", async () => ({
            _id: OID(),
            title: "Task",
            createdBy: creatorId,
            assignedTo: oldAssignee,
            save: async () => {},
        }));
        const res = createRes();
        await todoController.updateTodo(
            {
                user: { _id: creatorId, role: "employee" },
                params: { id: String(OID()) },
                body: { assignedTo: String(newAssignee) },
            },
            res
        );
        assert.equal(res.statusCode, 403);
        assert.equal(res.body.code, "TASK_REASSIGN_DENIED");
        assert.equal(res.body.message, "Only Admin or HR can reassign tasks");
    });

    it("attendance & regularization: preserves bare array on getAttendanceRecord, 207 partial, and no error field on dashboard 500", async () => {
        mock.method(Leave, "find", () => chainable([]));
        mock.method(CalendarDay, "find", () => chainable([]));
        mock.method(Attendance, "findOne", () => chainable(null));
        mock.method(Regularization, "find", () => chainable([]));
        const recRes = createRes();
        await attendanceController.getAttendanceRecord(
            { params: { userId: String(OID()) }, query: { month: "12", year: "2099" } },
            recRes
        );
        assert.equal(recRes.statusCode, 200);
        assert.deepEqual(recRes.body, []);

        mock.method(Attendance, "findOne", () => {
            throw new Error("DB boom");
        });
        const dashRes = createRes();
        const uid = OID();
        await attendanceController.getDashboardStats(
            { user: { _id: uid, role: "employee" }, params: { userId: String(uid) } },
            dashRes
        );
        assert.equal(dashRes.statusCode, 500);
        assert.equal("error" in dashRes.body, false);

        // 207 partial failure when attendance saves but regularization save throws
        mock.restoreAll();
        const regDoc = {
            _id: OID(),
            userId: OID(),
            status: "Pending",
            attendanceDate: new Date("2026-05-05T00:00:00+05:30"),
            requestedPunchIn: new Date("2026-05-05T09:30:00+05:30"),
            requestedPunchOut: new Date("2026-05-05T18:30:00+05:30"),
            save: async () => { throw new Error("write fail"); },
        };
        const attDoc = {
            _id: OID(),
            records: [],
            monthlySummary: [],
            save: async () => {},
        };
        mock.method(Regularization, "findById", async () => regDoc);
        mock.method(Attendance, "findOne", async () => attDoc);
        const partialRes = createRes();
        await attendanceController.updateRegularizationByAdmin(
            {
                user: { _id: OID(), role: "admin" },
                params: { regularizationId: String(regDoc._id) },
                body: { status: "Approved" },
            },
            partialRes
        );
        assert.equal(partialRes.statusCode, 207);
        assert.equal(partialRes.body.partial, true);
        assert.equal(partialRes.body.success, false);
    });

    it("auth, invoice & letters: preserves exact response shapes & 403/409/500 conventions", async () => {
        // Cannot register admin
        const regRes = createRes();
        await authController.register(
            { user: { _id: OID(), role: "admin" }, body: { role: "admin" }, files: {} },
            regRes
        );
        assert.equal(regRes.statusCode, 403);
        assert.equal(regRes.body.message, "Admin users cannot be created.");

        // Invoice returns data.id (not _id) and string serial
        mock.method(ClientInvoice, "findOne", () => chainable(null));
        const invId = OID();
        mock.method(ClientInvoice, "create", async (d) => ({ ...d, _id: invId, createdAt: new Date() }));
        const invRes = createRes();
        await authController.createClientInvoiceNumber(
            { body: { type: "DOM", service: "IT", serial: 5, invoiceDate: "2026-05-10" } },
            invRes
        );
        assert.equal(invRes.statusCode, 201);
        assert.equal(invRes.body.data.id, invId);
        assert.equal(invRes.body.data.serial, "5");
        assert.equal(invRes.body.data.invoiceNumber, "IART-DOM-IT-0526-5");

        // Self vs employee letter shape & 500 omits error key
        const uid = OID();
        mock.method(User, "findById", () => chainable({ _id: uid, employeeId: "IART001", name: "A", email: "a@b.com" }));
        mock.method(Letter, "find", () => chainable([{ _id: OID(), status: "active" }]));
        const selfRes = createRes();
        await authController.getSelfLetters({ user: { _id: uid } }, selfRes);
        assert.equal(selfRes.statusCode, 200);
        assert.equal(selfRes.body.data.totalLetters, 1);
        assert.equal("employee" in selfRes.body.data, false);

        mock.restoreAll();
        mock.method(User, "findById", () => { throw new Error("boom"); });
        const errRes = createRes();
        await authController.getSelfLetters({ user: { _id: uid } }, errRes);
        assert.equal(errRes.statusCode, 500);
        assert.equal("error" in errRes.body, false);

        // Ensure LeaveBalance model import sanity
        assert.ok(LeaveBalance);
    });
});
