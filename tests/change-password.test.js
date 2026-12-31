import { describe, it, mock, afterEach } from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";
import bcrypt from "bcryptjs";

import User from "../models/Users.js";
import authRoutes from "../routes/hrms/authRoutes.js";
import { changeUserPassword } from "../controller/hrms/authController.js";
import { validate } from "../middleware/validate.js";
import { changeUserPasswordSchema } from "../validators/auth.validator.js";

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
        then(resolve, reject) { return Promise.resolve(val).then(resolve, reject); },
    };
    return obj;
};

afterEach(() => {
    mock.restoreAll();
});

describe("PATCH /api/auth/users/:userId/change-password", () => {
    it("blocks employee, intern, and trainee roles with 403 at route level", async () => {
        const layer = authRoutes.stack.find(
            (l) => l.route?.path === "/users/:userId/change-password" && l.route.methods.patch
        );
        assert.ok(layer, "Route PATCH /users/:userId/change-password must exist");

        const guards = layer.route.stack.map((s) => s.handle).filter((fn) => fn.name !== "protect");
        for (const role of ["employee", "intern", "trainee"]) {
            const res = createRes();
            await guards[0]({ user: { role } }, res, () => {});
            assert.equal(res.statusCode, 403);
            assert.equal(res.body.success, false);
            assert.equal(res.body.message, "Access denied. Only Admin and HR can change user passwords.");
        }
    });

    it("validates userId, newPassword, confirmPassword, length, and match", () => {
        const mw = validate(changeUserPasswordSchema, { errorMode: "firstMessage" });
        const validId = String(OID());

        const cases = [
            [{ params: { userId: "bad" }, body: { newPassword: "secret", confirmPassword: "secret" } }, "Invalid user ID"],
            [{ params: { userId: validId }, body: { confirmPassword: "secret" } }, "New password is required"],
            [{ params: { userId: validId }, body: { newPassword: "123", confirmPassword: "123" } }, "New password must be at least 6 characters long"],
            [{ params: { userId: validId }, body: { newPassword: "password1" } }, "Confirm password is required"],
            [{ params: { userId: validId }, body: { newPassword: "password1", confirmPassword: "password2" } }, "New password and confirm password do not match"],
        ];

        for (const [req, expected] of cases) {
            const res = createRes();
            let called = false;
            mw(req, res, () => { called = true; });
            assert.equal(called, false);
            assert.equal(res.statusCode, 400);
            assert.equal(res.body.message, expected);
        }

        const okRes = createRes();
        let okCalled = false;
        mw(
            { params: { userId: validId }, body: { newPassword: "newPassword1", confirmPassword: "newPassword1" } },
            okRes,
            () => { okCalled = true; }
        );
        assert.equal(okCalled, true);
    });

    it("blocks HR from changing an admin account password with 403", async () => {
        const adminId = OID();
        mock.method(User, "findById", () => chainable({ _id: adminId, role: "admin" }));
        let updated = false;
        mock.method(User, "findByIdAndUpdate", () => {
            updated = true;
            return chainable(null);
        });

        const res = createRes();
        await changeUserPassword(
            {
                user: { _id: OID(), role: "hr" },
                params: { userId: String(adminId) },
                body: { newPassword: "newPassword1", confirmPassword: "newPassword1" },
            },
            res
        );
        assert.equal(res.statusCode, 403);
        assert.equal(res.body.message, "HR is not allowed to change admin account password");
        assert.equal(updated, false);
    });

    it("returns 404 when target user does not exist", async () => {
        mock.method(User, "findById", () => chainable(null));
        const res = createRes();
        await changeUserPassword(
            {
                user: { _id: OID(), role: "admin" },
                params: { userId: String(OID()) },
                body: { newPassword: "newPassword1", confirmPassword: "newPassword1" },
            },
            res
        );
        assert.equal(res.statusCode, 404);
        assert.equal(res.body.message, "User not found");
    });

    it("allows admin to change any user's password (including admin) and stores bcrypt hash", async () => {
        const targetId = OID();
        let savedHash = null;
        mock.method(User, "findById", () => chainable({ _id: targetId, role: "admin" }));
        mock.method(User, "findByIdAndUpdate", (_id, update) => {
            savedHash = update.$set.passwordHash;
            return chainable({ _id: targetId });
        });

        const res = createRes();
        await changeUserPassword(
            {
                user: { _id: OID(), role: "admin" },
                params: { userId: String(targetId) },
                body: { newPassword: "newPassword1", confirmPassword: "newPassword1" },
            },
            res
        );
        assert.equal(res.statusCode, 200);
        assert.deepEqual(res.body, { success: true, message: "Password changed successfully" });
        assert.ok(savedHash && savedHash !== "newPassword1");
        assert.equal(await bcrypt.compare("newPassword1", savedHash), true);
    });

    it("allows HR to change an employee's password", async () => {
        const targetId = OID();
        let savedHash = null;
        mock.method(User, "findById", () => chainable({ _id: targetId, role: "employee" }));
        mock.method(User, "findByIdAndUpdate", (_id, update) => {
            savedHash = update.$set.passwordHash;
            return chainable({ _id: targetId });
        });

        const res = createRes();
        await changeUserPassword(
            {
                user: { _id: OID(), role: "hr" },
                params: { userId: String(targetId) },
                body: { newPassword: "hrSetPassword", confirmPassword: "hrSetPassword" },
            },
            res
        );
        assert.equal(res.statusCode, 200);
        assert.equal(await bcrypt.compare("hrSetPassword", savedHash), true);
    });
});
