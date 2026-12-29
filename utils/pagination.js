/**
 * Generic pagination helpers.
 */

/**
 * Parse page, limit, and skip from query parameters (or Express req).
 *
 * @param {Record<string, unknown> | { query?: Record<string, unknown> }} queryOrReq
 * @param {{ defaultLimit?: number, maxLimit?: number }} [options]
 * @returns {{ page: number, limit: number, skip: number }}
 */
export const paginate = (
    queryOrReq = {},
    { defaultLimit = 20, maxLimit = 100 } = {}
) => {
    const query =
        queryOrReq && typeof queryOrReq === "object" && "query" in queryOrReq && queryOrReq.query
            ? queryOrReq.query
            : queryOrReq || {};

    const parsedPage = Number.parseInt(String(query.page ?? ""), 10);
    const parsedLimit = Number.parseInt(String(query.limit ?? ""), 10);

    const page = Number.isFinite(parsedPage) && parsedPage > 0 ? parsedPage : 1;
    const rawLimit = Number.isFinite(parsedLimit) && parsedLimit > 0 ? parsedLimit : defaultLimit;
    const limit = Math.min(Math.max(rawLimit, 1), maxLimit);

    return {
        page,
        limit,
        skip: (page - 1) * limit,
    };
};

/**
 * Parse page, limit, and skip with legacy `Number(...)` fallback and optional max cap.
 * Matches existing production behavior for endpoints with `defaultLimit = 10` (no cap or max 100).
 *
 * @param {Record<string, unknown>} [query={}]
 * @param {{ defaultLimit?: number, maxLimit?: number | null, fallbackLimit?: number }} [options]
 * @returns {{ page: number, limit: number, skip: number }}
 */
export const parsePageParams = (
    query = {},
    { defaultLimit = 10, maxLimit = null, fallbackLimit = defaultLimit } = {}
) => {
    const rawPage = Number(query.page ?? 1);
    const rawLimit = Number(query.limit ?? defaultLimit);

    const page = Math.max(Number.isFinite(rawPage) && rawPage > 0 ? rawPage : 1, 1);
    let limit = Math.max(Number.isFinite(rawLimit) && rawLimit > 0 ? rawLimit : fallbackLimit, 1);
    if (maxLimit !== null) limit = Math.min(limit, maxLimit);

    return {
        page,
        limit,
        skip: (page - 1) * limit,
    };
};

/**
 * Build standard pagination metadata for the project/task module:
 * `{ total, page, limit, pages }`.
 */
export const buildPageMeta = (total, page, limit) => ({
    total,
    page,
    limit,
    pages: total === 0 ? 0 : Math.ceil(total / limit),
});

/**
 * Build pagination metadata matching legacy endpoints:
 * `{ total, page, limit, totalPages }` (plus optional `hasNextPage` / `hasPreviousPage`).
 *
 * @param {number} total
 * @param {number} page
 * @param {number} limit
 * @param {{ minTotalPages?: number, includeFlags?: boolean }} [options]
 */
export const buildPaginationMeta = (
    total,
    page,
    limit,
    { minTotalPages = 0, includeFlags = false } = {}
) => {
    const totalPages = Math.max(Math.ceil(total / limit), minTotalPages);
    const meta = { total, page, limit, totalPages };
    if (includeFlags) {
        meta.hasNextPage = page * limit < total;
        meta.hasPreviousPage = page > 1;
    }
    return meta;
};
