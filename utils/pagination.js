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
 * Build standard pagination metadata.
 *
 * @param {number} total Total matching documents
 * @param {number} page Current 1-based page
 * @param {number} limit Page size
 * @returns {{ total: number, page: number, limit: number, pages: number }}
 */
export const buildPageMeta = (total, page, limit) => ({
    total,
    page,
    limit,
    pages: total === 0 ? 0 : Math.ceil(total / limit),
});
