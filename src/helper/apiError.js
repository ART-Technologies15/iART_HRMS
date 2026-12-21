/**
 * Extracts a human-readable error message and optional field-level validation
 * errors from an Axios error matching the API error envelope:
 *   { success: false, message: string, errors?: [{ field, message }] }
 */
export const getFieldErrors = (err) => {
  const errors = err?.response?.data?.errors;
  if (!Array.isArray(errors) || errors.length === 0) return {};

  return errors.reduce((acc, item) => {
    if (item?.field && item?.message && !acc[item.field]) {
      acc[item.field] = item.message;
    }
    return acc;
  }, {});
};

export const getErrorMessage = (err, fallback = "Something went wrong") => {
  const data = err?.response?.data;
  if (!data) {
    return err?.message || fallback;
  }

  const errors = Array.isArray(data.errors) ? data.errors : [];
  if (errors.length > 0) {
    const details = errors
      .map((item) => {
        if (!item) return "";
        if (typeof item === "string") return item;
        if (item.field && item.message) return `${item.field}: ${item.message}`;
        return item.message || "";
      })
      .filter(Boolean);

    if (details.length > 0) {
      return details.join("; ");
    }
  }

  return data.message || err?.message || fallback;
};

export const parseApiError = (err, fallback = "Something went wrong") => ({
  status: err?.response?.status ?? null,
  message: getErrorMessage(err, fallback),
  fieldErrors: getFieldErrors(err),
});
