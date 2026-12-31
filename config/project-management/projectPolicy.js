import { DEFAULT_PROJECT_STATUSES } from "../../constants/project-management/projectConstants.js";

/**
 * Policy & limits configuration for Projects & Tasks.
 *
 * Flipping STATUS_MANAGE_POLICY from "managers" to "members" allows any active
 * project member to create, edit, reorder, and remove non-protected statuses.
 */
export const STATUS_MANAGE_POLICIES = Object.freeze({
    MANAGERS: "managers",
    MEMBERS: "members",
});

export const STATUS_MANAGE_POLICY = STATUS_MANAGE_POLICIES.MANAGERS;

export const PROJECT_LIMITS = Object.freeze({
    MAX_STATUSES_PER_PROJECT: 30,
    MAX_STATUS_LABEL_LENGTH: 40,
    MAX_TASK_TITLE_LENGTH: 200,
    MAX_TASK_DESCRIPTION_LENGTH: 10000,
    MAX_SECTION_LENGTH: 80,
    MAX_TAG_LENGTH: 40,
    MAX_TAGS_COUNT: 20,
    MAX_REMARK_LENGTH: 500,
    MAX_COMMENT_LENGTH: 2000,
    TASK_HISTORY_SLICE: 50,
    DEFAULT_PAGE_LIMIT: 20,
    MAX_PAGE_LIMIT: 100,
});

export const DEFAULT_STATUS_DEFINITIONS = DEFAULT_PROJECT_STATUSES;
