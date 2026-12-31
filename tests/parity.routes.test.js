import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

const extractExports = (source) => {
    const names = new Set();
    for (const m of source.matchAll(/export\s+const\s+(\w+)\s*=/g)) names.add(m[1]);
    for (const m of source.matchAll(/export\s+function\s+(\w+)\s*\(/g)) names.add(m[1]);
    for (const m of source.matchAll(/export\s+async\s+function\s+(\w+)\s*\(/g)) names.add(m[1]);
    return [...names].sort();
};

const getRoutesFromExpressRouter = (router) => {
    const out = [];
    for (const layer of router.stack || []) {
        if (layer.route) {
            const methods = Object.keys(layer.route.methods)
                .filter((k) => layer.route.methods[k])
                .sort();
            for (const method of methods) {
                out.push(`${method.toUpperCase()} ${layer.route.path}`);
            }
        }
    }
    return out;
};

const parseRoutesFromGitSource = (source) => {
    const out = [];
    const normalized = source.replace(/\r?\n/g, " ");
    for (const m of normalized.matchAll(/router\.route\(\s*["'`]([^"'`]+)["'`]\s*\)((?:\s*\.\s*(?:get|post|put|patch|delete)\([^;]*?\))+)/g)) {
        const routePath = m[1];
        const chain = m[2];
        for (const cm of chain.matchAll(/\.\s*(get|post|put|patch|delete)\s*\(/g)) {
            out.push(`${cm[1].toUpperCase()} ${routePath}`);
        }
    }
    for (const m of normalized.matchAll(/router\.(get|post|put|patch|delete)\s*\(\s*["'`]([^"'`]+)["'`]/g)) {
        out.push(`${m[1].toUpperCase()} ${m[2]}`);
    }
    return out;
};

const gitShow = (relPath) =>
    execFileSync("git", ["show", `HEAD:${relPath}`], { encoding: "utf8" });

const CONTROLLER_MAP = [
    ...fs.readdirSync("controller/hrms").filter((f) => f.endsWith(".js")).map((f) => [`controller/${f}`, `controller/hrms/${f}`]),
    ...fs
        .readdirSync("controller/project-management")
        .filter((f) => f.endsWith(".js") && !["pmAuthController.js", "projectSummaryController.js"].includes(f))
        .map((f) => [`controller/${f}`, `controller/project-management/${f}`]),
].sort();

const ROUTE_MAP = [
    ...fs.readdirSync("routes/hrms").filter((f) => f.endsWith(".js") && f !== "index.js").map((f) => [`routes/${f}`, `routes/hrms/${f}`]),
    ["routes/projectRoutes.js", "routes/project-management/projectRoutes.js"],
].sort();

// Intentional additive routes introduced by the split & client-access plan
const ALLOWED_NEW_ROUTES = {
    "routes/hrms/clientAddressBook.routes.js": new Set([
        "PATCH /:id/password",
        "PATCH /:id/status",
    ]),
    "routes/project-management/projectRoutes.js": new Set([
        "GET /summary",
        "GET /summary/clients/:clientId/usage",
    ]),
};

const ALLOWED_NEW_CONTROLLER_EXPORTS = {
    "controller/hrms/clientAddressBook.controller.js": new Set([
        "setClientPassword",
        "toggleClientStatus",
    ]),
};

describe("Controller export parity vs git HEAD", () => {
    for (const [oldRel, newRel] of CONTROLLER_MAP) {
        it(`${newRel} preserves all exported functions from ${oldRel}`, () => {
            const oldExports = extractExports(gitShow(oldRel));
            const newExports = extractExports(fs.readFileSync(newRel, "utf8"));
            const allowed = ALLOWED_NEW_CONTROLLER_EXPORTS[newRel] || new Set();
            const filtered = newExports.filter((e) => !allowed.has(e));

            assert.deepEqual(filtered, oldExports, `Export mismatch in ${newRel}`);
        });
    }
});

describe("Route table parity vs git HEAD (exact methods, paths, and ordering)", () => {
    for (const [oldRel, newRel] of ROUTE_MAP) {
        it(`${newRel} preserves every route method and path from ${oldRel}`, async () => {
            const oldRoutes = parseRoutesFromGitSource(gitShow(oldRel)).sort();
            const mod = await import(`../${newRel}`);
            const newRoutes = getRoutesFromExpressRouter(mod.default);
            const allowed = ALLOWED_NEW_ROUTES[newRel] || new Set();
            const filtered = newRoutes.filter((r) => !allowed.has(r)).sort();

            assert.deepEqual(filtered, oldRoutes, `Route mismatch in ${newRel}`);
        });
    }

    it("preserves critical Express route ordering for shadowed dynamic params", async () => {
        const projectRouter = (await import("../routes/project-management/projectRoutes.js")).default;
        const projectRoutes = getRoutesFromExpressRouter(projectRouter);
        assert.ok(
            projectRoutes.indexOf("GET /projects/my") <
                projectRoutes.indexOf("GET /projects/:projectId"),
            "/projects/my must stay before /projects/:projectId"
        );
        assert.ok(
            projectRoutes.indexOf("PUT /projects/:projectId/statuses/reorder") <
                projectRoutes.indexOf("PATCH /projects/:projectId/statuses/:key"),
            "/statuses/reorder must stay before /statuses/:key"
        );

        const authRouter = (await import("../routes/hrms/authRoutes.js")).default;
        const authRoutes = getRoutesFromExpressRouter(authRouter);
        assert.ok(
            authRoutes.indexOf("GET /getProfile") < authRoutes.indexOf("DELETE /:id"),
            "/getProfile must stay before /:id"
        );
        assert.ok(
            authRoutes.indexOf("GET /getAllUsers") < authRoutes.indexOf("PUT /:id"),
            "/getAllUsers must stay before /:id"
        );

        const todoRouter = (await import("../routes/hrms/todo.routes.js")).default;
        const todoRoutes = getRoutesFromExpressRouter(todoRouter);
        assert.ok(
            todoRoutes.indexOf("GET /stats") < todoRoutes.indexOf("GET /:id"),
            "/stats must stay before /:id"
        );
        assert.ok(
            todoRoutes.indexOf("GET /user/:userId") < todoRoutes.indexOf("GET /:id"),
            "/user/:userId must stay before /:id"
        );
    });
});
