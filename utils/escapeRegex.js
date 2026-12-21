/**
 * Escape special regular expression characters in user-supplied search strings.
 *
 * @param {string} [text=""]
 * @returns {string}
 */
export const escapeRegex = (text = "") =>
    String(text).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

export default escapeRegex;
