import { describe, it } from "node:test";
import assert from "node:assert/strict";

import {
    ADMIN_HR_ROLES,
    ADMIN_ONLY,
    NON_ADMIN_ROLES,
    ROLES,
    hasRole,
    isAdmin,
    isAdminOrHr,
    isHr,
} from "../constants/roles.js";
import { authorizeRoles } from "../middleware/hrms/rbacMiddleware.js";
import { validate } from "../middleware/validate.js";
import { broadcastMailSchema } from "../validators/hrms/mail.validator.js";
import { saveCalendarMonthSchema, generateWeekendsSchema } from "../validators/hrms/calendar.validator.js";
import { createNotificationSchema } from "../validators/hrms/notification.validator.js";
import {
    clientIdParamSchema,
    createClientAddressSchema,
} from "../validators/hrms/clientAddressBook.validator.js";
import { applyLeaveSchema, updatePendingLeaveSchema } from "../validators/hrms/leave.validator.js";
import { createAssetSchema, assetIdParamSchema } from "../validators/hrms/asset.validator.js";
import {
    updateAttendanceSchema,
    reviewRegularizationSchema,
} from "../validators/hrms/attendance.validator.js";
import {
    createClientInvoiceSchema,
    letterIdParamSchema,
    toggleUserStatusSchema,
} from "../validators/auth.validator.js";
import {
    canRemoveFeedback,
    buildFeedbackRemovalFilter,
} from "../policies/hrms/feedback.policy.js";
import { isAdminOrOwner, isLeaveOwner } from "../policies/hrms/leave.policy.js";
import { canViewTodo, canEditTodoDetails, canDeleteTodo } from "../policies/hrms/todo.policy.js";
import {
    canViewDashboardStats,
    canUpdateRegularization,
    canViewRegularizationById,
} from "../policies/hrms/attendance.policy.js";
import {
    canUpdateUserProfile,
    isHrTargetingAdmin,
    shouldIdentityChangesGoToPending,
} from "../policies/auth.policy.js";

const createMockRes = () => {
    const res = {
        statusCode: 200,
        body: null,
        status(code) {
            this.statusCode = code;
            return this;
        },
        json(payload) {
            this.body = payload;
            return this;
        },
    };
    return res;
};

const runMiddleware = (mw, req) => {
    const res = createMockRes();
    let nextCalled = false;
    mw(req, res, () => {
        nextCalled = true;
    });
    return { res, nextCalled };
};

describe("Role constants & helpers", () => {
    it("identifies admin, hr, and non-admin roles accurately", () => {
        assert.equal(isAdmin({ role: ROLES.ADMIN }), true);
        assert.equal(isAdmin({ role: ROLES.HR }), false);
        assert.equal(isHr({ role: ROLES.HR }), true);
        assert.equal(isAdminOrHr({ role: ROLES.ADMIN }), true);
        assert.equal(isAdminOrHr({ role: ROLES.HR }), true);
        assert.equal(isAdminOrHr({ role: ROLES.EMPLOYEE }), false);
        assert.equal(hasRole({ role: "ADMIN" }, ADMIN_ONLY, { caseInsensitive: true }), true);
        assert.equal(hasRole({ role: "ADMIN" }, ADMIN_ONLY), false);
        assert.equal(NON_ADMIN_ROLES.includes(ROLES.ADMIN), false);
        assert.equal(NON_ADMIN_ROLES.includes(ROLES.HR), true);
        assert.equal(NON_ADMIN_ROLES.includes(ROLES.EMPLOYEE), true);
    });
});

describe("authorizeRoles middleware", () => {
    it("returns 401 when req.user is missing", () => {
        const mw = authorizeRoles(ADMIN_ONLY, { message: "Admins only." });
        const { res, nextCalled } = runMiddleware(mw, {});
        assert.equal(nextCalled, false);
        assert.equal(res.statusCode, 401);
        assert.equal(res.body.success, false);
    });

    it("returns 403 with exact custom message and extra payload for disallowed role", () => {
        const mw = authorizeRoles(ADMIN_ONLY, {
            message: "Only Admin can view another user's tasks",
            extra: { code: "ADMIN_ONLY" },
        });
        const { res, nextCalled } = runMiddleware(mw, { user: { role: ROLES.HR } });
        assert.equal(nextCalled, false);
        assert.equal(res.statusCode, 403);
        assert.deepEqual(res.body, {
            success: false,
            message: "Only Admin can view another user's tasks",
            code: "ADMIN_ONLY",
        });
    });

    it("calls next() when user has allowed role", () => {
        const mw = authorizeRoles(ADMIN_HR_ROLES, { message: "Denied" });
        const { nextCalled } = runMiddleware(mw, { user: { role: ROLES.HR } });
        assert.equal(nextCalled, true);
    });
});

describe("validate middleware (firstMessage mode)", () => {
    it("preserves exact legacy error messages on invalid bodies and params", () => {
        const cases = [
            [broadcastMailSchema, { body: {} }, "subject and message are required"],
            [saveCalendarMonthSchema, { body: { month: 1 } }, "month, year and nonWorkingDays[] are required"],
            [generateWeekendsSchema, { body: {} }, "Year is required"],
            [createNotificationSchema, { body: { title: "Hi" } }, "Title, body, dateFrom and dateTo are required."],
            [createClientAddressSchema, { body: { name: "" } }, "Client name is required"],
            [clientIdParamSchema, { params: { id: "bad-id" } }, "Invalid client ID"],
            [applyLeaveSchema, { body: { userId: "1" } }, "Missing fields: userId, reason, leaveDays"],
            [updatePendingLeaveSchema, { body: { reason: "  " } }, "Reason is required"],
            [createAssetSchema, { body: { assetCode: "A1" } }, "Asset Code, Asset Name and Category are required."],
            [assetIdParamSchema, { params: { id: "bad" } }, "Invalid Asset Id."],
            [updateAttendanceSchema, { body: { userId: "1" } }, "userId and date are required."],
            [reviewRegularizationSchema, { params: { regularizationId: "bad" }, body: { status: "Approved" } }, "Invalid regularization ID."],
            [toggleUserStatusSchema, { body: { isActive: "true" } }, "isActive must be a boolean value"],
            [createClientInvoiceSchema, { body: { serial: 1 } }, "Invoice date is required."],
            [letterIdParamSchema, { params: { id: "not-oid" } }, "Invalid letter ID."],
        ];

        for (const [schema, req, expectedMsg] of cases) {
            const mw = validate(schema, { errorMode: "firstMessage" });
            const { res, nextCalled } = runMiddleware(mw, req);
            assert.equal(nextCalled, false);
            assert.equal(res.statusCode, 400);
            assert.equal(res.body.success, false);
            assert.equal(res.body.message, expectedMsg);
        }
    });
});

describe("Domain policies", () => {
    it("enforces feedback removal ownership & admin override", () => {
        assert.equal(canRemoveFeedback({ role: "admin" }), true);
        assert.equal(canRemoveFeedback({ role: "employee" }), false);
        assert.equal(canRemoveFeedback({ role: "employee", employeeId: "EMP1" }), true);
        assert.deepEqual(buildFeedbackRemovalFilter("abc", { role: "admin" }), {
            _id: "abc",
            isRemoved: false,
        });
        assert.deepEqual(buildFeedbackRemovalFilter("abc", { role: "employee", employeeId: "EMP1" }), {
            _id: "abc",
            isRemoved: false,
            employeeId: "EMP1",
        });
    });

    it("enforces leave ownership and admin-only override", () => {
        assert.equal(isAdminOrOwner({ role: "admin", _id: "1" }, "2"), true);
        assert.equal(isAdminOrOwner({ role: "hr", _id: "1" }, "2"), false);
        assert.equal(isAdminOrOwner({ role: "employee", _id: "2" }, "2"), true);
        assert.equal(isLeaveOwner({ _id: "2" }, { userId: "2" }), true);
    });

    it("enforces todo view, edit, and delete rules", () => {
        const todo = { createdBy: "u1", assignedTo: "u2" };
        assert.equal(canViewTodo(todo, { role: "hr" }, "hr1"), true);
        assert.equal(canViewTodo(todo, { role: "employee" }, "u2"), true);
        assert.equal(canViewTodo(todo, { role: "employee" }, "u3"), false);
        assert.equal(canEditTodoDetails(todo, { role: "employee" }, "u1"), true);
        assert.equal(canEditTodoDetails(todo, { role: "employee" }, "u2"), false);
        assert.equal(canDeleteTodo(todo, { role: "admin" }, "a1"), true);
        assert.equal(canDeleteTodo(todo, { role: "hr" }, "hr1"), false);
        assert.equal(canDeleteTodo({ createdBy: "u1", assignedTo: "u1" }, { role: "employee" }, "u1"), true);
    });

    it("enforces attendance and auth policy rules", () => {
        assert.equal(canViewDashboardStats({ role: "admin", _id: "1" }, "2"), true);
        assert.equal(canViewDashboardStats({ role: "hr", _id: "1" }, "2"), false);
        assert.equal(canUpdateRegularization({ role: "admin", _id: "1" }, { userId: "2" }), true);
        assert.equal(canViewRegularizationById({ role: "hr", _id: "1" }, { userId: { _id: "2" } }), false);
        assert.equal(canUpdateUserProfile({ role: "hr", _id: "1" }, "2"), true);
        assert.equal(isHrTargetingAdmin({ role: "hr" }, { role: "admin" }), true);
        assert.equal(shouldIdentityChangesGoToPending({ role: "hr", _id: "1" }, "1"), true);
        assert.equal(shouldIdentityChangesGoToPending({ role: "admin", _id: "1" }, "1"), false);
    });
});
