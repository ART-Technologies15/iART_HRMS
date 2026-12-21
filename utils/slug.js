/**
 * Convert a human-readable status label into a normalized immutable snake_case key.
 * Example: toStatusKey("In Review!") -> "in_review"
 *
 * @param {string} label
 * @param {number} [maxLength=40]
 * @returns {string}
 */
export const toStatusKey = (label, maxLength = 40) => {
    const normalized = String(label ?? "")
        .trim()
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "_")
        .replace(/^_+|_+$/g, "")
        .replace(/_+/g, "_");

    return normalized.slice(0, maxLength).replace(/_+$/g, "");
};

export default toStatusKey;
