import { describe, it, mock, afterEach } from "node:test";
import assert from "node:assert/strict";

import User from "../models/Users.js";
import mailer from "../utils/mailer.js";
import {
    sendRegularizationNotification,
    sendRegularizationSelfNotification,
} from "../services/hrms/mailService.js";

const chainable = (val) => ({
    select() {
        return Promise.resolve(val);
    },
});

afterEach(() => {
    mock.restoreAll();
});

describe("Regularization emails format date & time in IST (+05:30)", () => {
    const regularization = {
        userId: "user1",
        // 2026-12-27T18:30:00.000Z === 28 Dec 2026 00:00 AM IST
        attendanceDate: new Date("2026-12-27T18:30:00.000Z"),
        requestType: "Missed Punch",
        currentPunchIn: new Date("2026-12-28T04:00:00.000Z"), // 09:30 AM IST
        currentPunchOut: null,
        requestedPunchIn: new Date("2026-12-28T04:05:00.000Z"), // 09:35 AM IST
        requestedPunchOut: new Date("2026-12-28T13:00:00.000Z"), // 06:30 PM IST
        reason: "Forgot to punch out",
    };

    const stubUsers = () => {
        mock.method(User, "findById", () =>
            chainable({
                name: "Test User",
                email: "user@example.com",
                mobile: "9999999999",
                employeeId: "IART001",
                department: "IT",
                designation: "Dev",
            })
        );
        mock.method(User, "find", (filter) => {
            const isAdmin = String(filter?.role?.$regex).includes("admin");
            return chainable([
                {
                    name: isAdmin ? "Admin One" : "HR One",
                    email: isAdmin ? "admin@example.com" : "hr@example.com",
                },
            ]);
        });
    };

    it("sendRegularizationNotification renders IST date and times", async () => {
        stubUsers();
        let sent = null;
        mock.method(mailer, "sendMail", async (payload) => {
            sent = payload;
        });

        await sendRegularizationNotification(regularization);
        assert.ok(sent);
        assert.match(sent.html, /28 Dec 2026/);
        assert.match(sent.html, /09:30 AM/);
        assert.match(sent.html, /09:35 AM/);
        assert.match(sent.html, /06:30 PM/);
        assert.doesNotMatch(sent.html, /27 Dec 2026/);
        assert.doesNotMatch(sent.html, /04:00 AM/);
    });

    it("sendRegularizationSelfNotification renders IST date and times", async () => {
        stubUsers();
        let sent = null;
        mock.method(mailer, "sendMail", async (payload) => {
            sent = payload;
        });

        await sendRegularizationSelfNotification(regularization);
        assert.ok(sent);
        assert.match(sent.html, /28 Dec 2026/);
        assert.match(sent.html, /09:30 AM/);
        assert.match(sent.html, /09:35 AM/);
        assert.match(sent.html, /06:30 PM/);
        assert.doesNotMatch(sent.html, /27 Dec 2026/);
        assert.doesNotMatch(sent.html, /04:05 AM/);
    });
});
