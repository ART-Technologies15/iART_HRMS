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
    // Normalize multiline calls like router.post(\n  "/path", ...
    const normalized = source.replace(/\r?\n/g, " ");
    // Handle router.route("/path").get(...).post(...).patch(...).delete(...)
    for (const m of normalized.matchAll(/router\.route\(\s*["'`]([^"'`]+)["'`]\s*\)((?:\s*\.\s*(?:get|post|put|patch|delete)\([^;]*?\))+)/g)) {
        const routePath = m[1];
        const chain = m[2];
        for (const cm of chain.matchAll(/\.\s*(get|post|put|patch|delete)\s*\(/g)) {
            out.push(`${cm[1].toUpperCase()} ${routePath}`);
        }
    }
    // Handle router.<method>("/path", ...)
    for (const m of normalized.matchAll(/router\.(get|post|put|patch|delete)\s*\(\s*["'`]([^"'`]+)["'`]/g)) {
        out.push(`${m[1].toUpperCase()} ${m[2]}`);
    }
    return out;
};

const gitShow = (relPath) =>
    execFileSync("git", ["show", `HEAD:${relPath}`], { encoding: "utf8" });

describe("Controller export parity vs git HEAD", () => {
    const controllerFiles = fs
        .readdirSync("controller")
        .filter((f) => f.endsWith(".js"))
        .sort();

    for (const file of controllerFiles) {
        it(`controller/${file} preserves all exported functions`, () => {
            const oldSource = gitShow(`controller/${file}`);
            const newSource = fs.readFileSync(path.join("controller", file), "utf8");
            const oldExports = extractExports(oldSource);
            const newExports = extractExports(newSource);

            assert.deepEqual(
                newExports,
                oldExports,
                `Export mismatch in controller/${file}`
            );
        });
    }
});

describe("Route table parity vs git HEAD (exact methods, paths, and ordering)", () => {
    const routeFiles = fs
        .readdirSync("routes")
        .filter((f) => f.endsWith(".js"))
        .sort();

    for (const file of routeFiles) {
        it(`routes/${file} preserves every route method and path`, async () => {
            const oldSource = gitShow(`routes/${file}`);
            const oldRoutes = parseRoutesFromGitSource(oldSource).sort();

            const mod = await import(`../routes/${file}`);
            const router = mod.default;
            const newRoutes = getRoutesFromExpressRouter(router).sort();

            assert.deepEqual(
                newRoutes,
                oldRoutes,
                `Route mismatch in routes/${file}`
            );
        });
    }

    it("preserves critical Express route ordering for shadowed dynamic params", async () => {
        const projectRouter = (await import("../routes/projectRoutes.js")).default;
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

        const authRouter = (await import("../routes/authRoutes.js")).default;
        const authRoutes = getRoutesFromExpressRouter(authRouter);
        assert.ok(
            authRoutes.indexOf("GET /getProfile") < authRoutes.indexOf("DELETE /:id"),
            "/getProfile must stay before /:id"
        );
        assert.ok(
            authRoutes.indexOf("GET /getAllUsers") < authRoutes.indexOf("PUT /:id"),
            "/getAllUsers must stay before /:id"
        );

        const todoRouter = (await import("../routes/todo.routes.js")).default;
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
