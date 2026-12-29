import AttendanceAudit from "../models/AttendanceAudit.js";

/**
 * Pure data-access methods for the AttendanceAudit collection.
 */

export const create = (data) => AttendanceAudit.create(data);
