/**
 * Standard JSON response envelope helpers: { success, message, data }.
 */

/**
 * Send a success JSON response.
 *
 * @param {import("express").Response} res
 * @param {unknown} [data=null]
 * @param {string} [message="Success"]
 * @param {number} [statusCode=200]
 */
export const ok = (res, data = null, message = "Success", statusCode = 200) =>
    res.status(statusCode).json({ success: true, message, data });

/**
 * Send an error JSON response.
 *
 * @param {import("express").Response} res
 * @param {string} [message="Bad Request"]
 * @param {number} [statusCode=400]
 * @param {Record<string, unknown>} [extra={}] Optional extra top-level keys (e.g. errors)
 */
export const fail = (res, message = "Bad Request", statusCode = 400, extra = {}) =>
    res.status(statusCode).json({ success: false, message, ...extra });
